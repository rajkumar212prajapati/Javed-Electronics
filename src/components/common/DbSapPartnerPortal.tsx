import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  Store,
  Boxes,
  UserPlus,
  Bike,
  Warehouse,
  Building2,
  Briefcase,
  Scan,
  LogIn,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  PackageCheck,
  Flame,
  Clock,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { PackerOnboardingManager } from '../wms/PackerOnboardingManager';
import { OperationalEmployeeRegistrationModal } from '../hr/OperationalEmployeeRegistrationModal';
import { OutletOwnershipModelType, StoreType } from '../../types/multiOutlet';
import { INDIAN_STATES_AND_UTS } from '../../utils/indiaStates';
import { recordUserGranularConsent } from '../../services/complianceService';
import { maskAadhaarNumber } from '../../utils/complianceGuards';
import {
  HandwrittenCaptcha,
  generateCaptchaCode,
  validateCaptchaInput,
} from './HandwrittenCaptcha';

// Operational Registration Session Window: 15.00 minutes = 900 seconds
const OPERATIONAL_REG_TIMEOUT_SEC = 15 * 60;

function formatRegTimerMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

type ActiveRegistrationModal =
  | null
  | 'rider_register'
  | 'store_register'
  | 'mother_hub_register'
  | 'b2b_dealer_register'
  | 'vendor_register';

export const DbSapPartnerPortal: React.FC = () => {
  const {
    isAuthenticated,
    currentUser,
    currentRole,
    setIsOperationalView,
    setIsPartnerPortalOpen,
    setActiveModal,
    logoutUser,
    outlets,
    brandingSettings,
    onboardNewRider,
    createOutlet,
    createStoreStaffAccount,
    createMotherHub,
    createB2BDealer,
    createHubOrDealerStaffAccount,
    businessCategories,
  } = useStore();

  const [showPackerOnboarding, setShowPackerOnboarding] = useState(false);
  const [showEmployeeRegistration, setShowEmployeeRegistration] = useState(false);
  const [activeRegModal, setActiveRegModal] = useState<ActiveRegistrationModal>(null);
  const [regError, setRegError] = useState<string | null>(null);
  const [partnerConsentAccepted, setPartnerConsentAccepted] = useState(false);
  const [regSuccess, setRegSuccess] = useState<{
    title: string;
    subtitle: string;
    loginEmail?: string;
    roleLabel?: string;
  } | null>(null);

  // Rider Registration Form
  const [riderName, setRiderName] = useState('');
  const [riderPhone, setRiderPhone] = useState('');
  const [riderEmail, setRiderEmail] = useState('');
  const [riderPassword, setRiderPassword] = useState('');
  const [riderVehicleNo, setRiderVehicleNo] = useState('');
  const [riderState, setRiderState] = useState('Maharashtra');
  const [riderDistrict, setRiderDistrict] = useState('');
  const [riderAadhar, setRiderAadhar] = useState('');
  const [riderPan, setRiderPan] = useState('');
  const [riderBankAcc, setRiderBankAcc] = useState('');
  const [riderIfsc, setRiderIfsc] = useState('');

  // Store / Franchise Registration Form
  const [storeName, setStoreName] = useState('');
  const [storeOwnerName, setStoreOwnerName] = useState('');
  const [storePhone, setStorePhone] = useState('');
  const [storeEmail, setStoreEmail] = useState('');
  const [storePassword, setStorePassword] = useState('');
  const [storeOwnership, setStoreOwnership] = useState<OutletOwnershipModelType>('FOFO');
  const [storeType, setStoreType] = useState<StoreType>('electronics_superstore');
  const [storeCity, setStoreCity] = useState('');
  const [storeDistrict, setStoreDistrict] = useState('');
  const [storeState, setStoreState] = useState('Maharashtra');
  const [storePincode, setStorePincode] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [storeGstin, setStoreGstin] = useState('');
  const [storePan, setStorePan] = useState('');

  // Mother Hub Registration Form
  const [hubName, setHubName] = useState('');
  const [hubShortName, setHubShortName] = useState('');
  const [hubCode, setHubCode] = useState('');
  const [hubManagerName, setHubManagerName] = useState('');
  const [hubPhone, setHubPhone] = useState('');
  const [hubEmail, setHubEmail] = useState('');
  const [hubPassword, setHubPassword] = useState('');
  const [hubCity, setHubCity] = useState('');
  const [hubDistrict, setHubDistrict] = useState('');
  const [hubState, setHubState] = useState('Maharashtra');
  const [hubPincode, setHubPincode] = useState('');
  const [hubAddress, setHubAddress] = useState('');
  const [hubGstin, setHubGstin] = useState('');

  // B2B Dealer Registration Form
  const [dealerName, setDealerName] = useState('');
  const [dealerShortName, setDealerShortName] = useState('');
  const [dealerCode, setDealerCode] = useState('');
  const [dealerContact, setDealerContact] = useState('');
  const [dealerPhone, setDealerPhone] = useState('');
  const [dealerEmail, setDealerEmail] = useState('');
  const [dealerPassword, setDealerPassword] = useState('');
  const [dealerCity, setDealerCity] = useState('');
  const [dealerDistrict, setDealerDistrict] = useState('');
  const [dealerState, setDealerState] = useState('Maharashtra');
  const [dealerAddress, setDealerAddress] = useState('');
  const [dealerGstin, setDealerGstin] = useState('');

  // Vendor / Seller Registration Form
  const [vendorName, setVendorName] = useState('');
  const [vendorPhone, setVendorPhone] = useState('');
  const [vendorEmail, setVendorEmail] = useState('');
  const [vendorPassword, setVendorPassword] = useState('');
  const [vendorState, setVendorState] = useState('Maharashtra');
  const [vendorDistrict, setVendorDistrict] = useState('');

  // Operational Registration 15.00-minute Timer & Handwritten CAPTCHA
  const [regSecondsLeft, setRegSecondsLeft] = useState<number>(OPERATIONAL_REG_TIMEOUT_SEC);
  const [regTimeoutNotice, setRegTimeoutNotice] = useState<string | null>(null);
  const [regCaptchaCode, setRegCaptchaCode] = useState<string>(() => generateCaptchaCode(6));
  const [regCaptchaInput, setRegCaptchaInput] = useState('');
  const [regCaptchaError, setRegCaptchaError] = useState<string | null>(null);

  const clearAllRegistrationFormFields = useCallback(() => {
    // Clear Rider fields
    setRiderName('');
    setRiderPhone('');
    setRiderEmail('');
    setRiderPassword('');
    setRiderVehicleNo('');
    setRiderState('Maharashtra');
    setRiderDistrict('');
    setRiderAadhar('');
    setRiderPan('');
    setRiderBankAcc('');
    setRiderIfsc('');
    // Clear Store fields
    setStoreName('');
    setStoreOwnerName('');
    setStorePhone('');
    setStoreEmail('');
    setStorePassword('');
    setStoreOwnership('FOFO');
    setStoreType('electronics_superstore');
    setStoreCity('');
    setStoreDistrict('');
    setStoreState('Maharashtra');
    setStorePincode('');
    setStoreAddress('');
    setStoreGstin('');
    setStorePan('');
    // Clear HubOS fields
    setHubName('');
    setHubShortName('');
    setHubCode('');
    setHubManagerName('');
    setHubPhone('');
    setHubEmail('');
    setHubPassword('');
    setHubCity('');
    setHubDistrict('');
    setHubState('Maharashtra');
    setHubPincode('');
    setHubAddress('');
    setHubGstin('');
    // Clear B2B Dealer fields
    setDealerName('');
    setDealerShortName('');
    setDealerCode('');
    setDealerContact('');
    setDealerPhone('');
    setDealerEmail('');
    setDealerPassword('');
    setDealerCity('');
    setDealerDistrict('');
    setDealerState('Maharashtra');
    setDealerAddress('');
    setDealerGstin('');
    // Clear Vendor fields
    setVendorName('');
    setVendorPhone('');
    setVendorEmail('');
    setVendorPassword('');
    setVendorState('Maharashtra');
    setVendorDistrict('');
    // Reset Handwritten CAPTCHA & Consent
    setRegCaptchaCode(generateCaptchaCode(6));
    setRegCaptchaInput('');
    setRegCaptchaError(null);
    setPartnerConsentAccepted(false);
  }, []);

  // 15.00-minute live countdown strictly for Operational Registration modals
  useEffect(() => {
    if (!activeRegModal || regSuccess) return;
    const interval = setInterval(() => {
      setRegSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimeout(() => {
            clearAllRegistrationFormFields();
            setRegError(null);
            setRegTimeoutNotice(
              'Registration time limit (15:00) expired. All entered information has been cleared — please re-enter all details to continue.'
            );
          }, 0);
          return OPERATIONAL_REG_TIMEOUT_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeRegModal, regSuccess, clearAllRegistrationFormFields]);

  const openStaffLoginModal = () => {
    setActiveModal('operational_login');
  };

  const resetRegModalState = (modal: ActiveRegistrationModal) => {
    setRegError(null);
    setRegSuccess(null);
    setRegTimeoutNotice(null);
    setRegSecondsLeft(OPERATIONAL_REG_TIMEOUT_SEC);
    setRegCaptchaCode(generateCaptchaCode(6));
    setRegCaptchaInput('');
    setRegCaptchaError(null);
    setPartnerConsentAccepted(false);
    setActiveRegModal(modal);
  };

  const handleCloseRegModal = () => {
    setActiveRegModal(null);
    setRegError(null);
    setRegSuccess(null);
    setRegTimeoutNotice(null);
    setRegCaptchaError(null);
    setRegCaptchaInput('');
    setPartnerConsentAccepted(false);
  };

  const handleManualRegCaptchaRefresh = () => {
    setRegCaptchaCode(generateCaptchaCode(6));
    setRegCaptchaInput('');
    setRegCaptchaError(null);
  };

  const validateRegCaptchaOrRefresh = (): boolean => {
    setRegTimeoutNotice(null);
    if (!validateCaptchaInput(regCaptchaInput, regCaptchaCode)) {
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      setRegCaptchaError(
        'Incorrect verification text entered. A new handwritten code has been generated — please try again.'
      );
      return false;
    }
    setRegCaptchaError(null);
    return true;
  };

  const handleBackToStorefront = () => {
    setIsPartnerPortalOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResumeDashboard = () => {
    setIsOperationalView(true);
    setIsPartnerPortalOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Form Submit Handlers
  const handleRiderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    if (!partnerConsentAccepted) {
      setRegError('You must tick the KYC & Privacy consent checkbox before submitting rider registration.');
      return;
    }
    if (!validateRegCaptchaOrRefresh()) return;
    const cleanState = riderState.trim();
    const cleanDistrict = riderDistrict.trim();
    const matchedOutlet =
      outlets.find(
        (o) =>
          o.district?.toLowerCase() === cleanDistrict.toLowerCase() ||
          o.city?.toLowerCase() === cleanDistrict.toLowerCase()
      ) ||
      outlets.find((o) => o.state?.toLowerCase() === cleanState.toLowerCase()) ||
      outlets[0];

    const maskedAadhar = maskAadhaarNumber(riderAadhar.trim());

    const res = onboardNewRider({
      name: riderName.trim(),
      phone: riderPhone.trim(),
      email: riderEmail.trim(),
      password: riderPassword.trim() || 'rider123',
      vehicleNo: riderVehicleNo.trim(),
      outletId: matchedOutlet?.id || 'out_nalasopara',
      outletName: matchedOutlet?.name || `${cleanDistrict}, ${cleanState}`,
      state: cleanState,
      district: cleanDistrict,
      aadharNumber: maskedAadhar,
      panNumber: riderPan.trim().toUpperCase(),
      bankAccountNo: riderBankAcc.trim(),
      ifscCode: riderIfsc.trim().toUpperCase(),
    });
    if (!res.success) {
      setRegError(res.message);
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      return;
    }
    void recordUserGranularConsent({
      userId: riderEmail.trim().toLowerCase() || riderPhone.trim(),
      userRole: 'delivery_staff',
      purpose: 'rider_kyc',
      isMandatory: true,
      sourceForm: 'partner_portal_rider_kyc',
      policyType: 'privacy',
      policyVersionLabel: '1.0',
      explicitlyChecked: true,
    }).catch(() => {});
    setRegSuccess({
      title: 'Delivery Rider Registered',
      subtitle: `${riderName.trim()} (${cleanDistrict}, ${cleanState}) has been onboarded to the delivery fleet (Aadhaar stored masked as ${maskedAadhar}).`,
      loginEmail: riderEmail.trim(),
      roleLabel: 'Delivery Rider',
    });
    setRiderName('');
    setRiderPhone('');
    setRiderEmail('');
    setRiderPassword('');
    setRiderVehicleNo('');
    setRiderDistrict('');
    setRiderAadhar('');
    setRiderPan('');
    setRiderBankAcc('');
    setRiderIfsc('');
    setPartnerConsentAccepted(false);
    setRegCaptchaCode(generateCaptchaCode(6));
    setRegCaptchaInput('');
  };

  const handleStoreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    if (!partnerConsentAccepted) {
      setRegError('You must tick the Partner Onboarding & Privacy consent checkbox before submitting.');
      return;
    }
    if (!validateRegCaptchaOrRefresh()) return;
    const cleanDistrict = storeDistrict.trim();
    const cleanCity = storeCity.trim() || cleanDistrict;
    const cleanCode = `OUT-${cleanCity.slice(0, 3).toUpperCase() || 'STR'}-${Math.floor(100 + Math.random() * 900)}`;
    const outletRes = createOutlet({
      code: cleanCode,
      name: storeName.trim(),
      storeType,
      businessCategoryId: businessCategories[0]?.id || 'bcat_electronics',
      ownershipModel: storeOwnership,
      parentCompany: brandingSettings.brandName,
      ownerName: storeOwnerName.trim(),
      ownerPhone: storePhone.trim(),
      ownerEmail: storeEmail.trim().toLowerCase(),
      managerName: storeOwnerName.trim(),
      managerPhone: storePhone.trim(),
      gstin: storeGstin.trim().toUpperCase(),
      pan: storePan.trim().toUpperCase(),
      address: storeAddress.trim(),
      city: cleanCity,
      district: cleanDistrict,
      state: storeState.trim(),
      pincode: storePincode.trim(),
      coordinates: { lat: 19.42, lng: 72.81 },
      operatingHours: { open: '09:30 AM', close: '09:30 PM', daysOpen: 'Mon - Sun' },
      holidays: [],
      serviceablePincodes: storePincode.trim() ? [storePincode.trim()] : [],
      deliveryRadiusKm: 8,
      staffCount: 4,
      commissionRate: 10,
      status: 'pending_approval',
    });

    if (!outletRes.success) {
      setRegError(outletRes.message);
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      return;
    }

    const staffRes = createStoreStaffAccount({
      name: storeOwnerName.trim(),
      email: storeEmail.trim().toLowerCase(),
      phone: storePhone.trim(),
      password: storePassword.trim() || 'store123',
      role: 'store_manager',
      outletId: outletRes.outlet?.id,
      outletName: storeName.trim(),
      state: storeState.trim(),
      district: cleanDistrict,
    });

    if (!staffRes.success) {
      setRegError(staffRes.message);
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      return;
    }

    void recordUserGranularConsent({
      userId: storeEmail.trim().toLowerCase(),
      userRole: 'store_manager',
      purpose: 'vendor_onboarding',
      isMandatory: true,
      sourceForm: 'partner_portal_store_register',
      policyType: 'privacy',
      policyVersionLabel: '1.0',
      explicitlyChecked: true,
    }).catch(() => {});
    setRegSuccess({
      title: 'Store Partner Registered',
      subtitle: `${storeName.trim()} (${cleanDistrict}, ${storeState.trim()}) has been submitted for approval and your Store Manager login is active.`,
      loginEmail: storeEmail.trim().toLowerCase(),
      roleLabel: 'Store / Franchise Manager',
    });
    setStoreName('');
    setStoreOwnerName('');
    setStorePhone('');
    setStoreEmail('');
    setStorePassword('');
    setStoreCity('');
    setStoreDistrict('');
    setStorePincode('');
    setStoreAddress('');
    setStoreGstin('');
    setStorePan('');
    setPartnerConsentAccepted(false);
    setRegCaptchaCode(generateCaptchaCode(6));
    setRegCaptchaInput('');
  };

  const handleMotherHubSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    if (!partnerConsentAccepted) {
      setRegError('You must tick the Partner Onboarding & Privacy consent checkbox before submitting.');
      return;
    }
    if (!validateRegCaptchaOrRefresh()) return;
    const cleanDistrict = hubDistrict.trim();
    const cleanCity = hubCity.trim() || cleanDistrict;
    const code = hubCode.trim().toUpperCase() || `MH-${Math.floor(100 + Math.random() * 900)}`;
    const hubRes = createMotherHub({
      code,
      name: hubName.trim(),
      shortName: hubShortName.trim() || hubName.trim(),
      city: cleanCity,
      district: cleanDistrict,
      state: hubState.trim(),
      address: hubAddress.trim(),
      gstin: hubGstin.trim().toUpperCase(),
      pincode: hubPincode.trim(),
      phone: hubPhone.trim(),
      email: hubEmail.trim().toLowerCase(),
      managerName: hubManagerName.trim(),
      totalCapacityPallets: 1000,
      occupiedPallets: 0,
      activeVehiclesCount: 2,
      serviceableOutlets: [],
      bankDetails: {
        bankName: 'HDFC Bank',
        accountHolderName: hubName.trim(),
        accountNumber: 'Pending KYC Update',
        ifscCode: 'HDFC0000001',
        accountType: 'current',
        upiId: `${code.toLowerCase()}@hdfcbank`,
      },
      settlementBalance: 0,
    });

    if (!hubRes.success) {
      setRegError(hubRes.message);
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      return;
    }

    const accRes = createHubOrDealerStaffAccount({
      name: hubManagerName.trim(),
      email: hubEmail.trim().toLowerCase(),
      phone: hubPhone.trim(),
      password: hubPassword.trim() || 'hub12345',
      role: 'mother_hub_admin',
      motherHubId: hubRes.hub?.id,
      state: hubState.trim(),
      district: cleanDistrict,
    });

    if (!accRes.success) {
      setRegError(accRes.message);
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      return;
    }

    void recordUserGranularConsent({
      userId: hubEmail.trim().toLowerCase(),
      userRole: 'mother_hub_admin',
      purpose: 'vendor_onboarding',
      isMandatory: true,
      sourceForm: 'partner_portal_mother_hub',
      policyType: 'privacy',
      policyVersionLabel: '1.0',
      explicitlyChecked: true,
    }).catch(() => {});
    setRegSuccess({
      title: 'HubOS Facility Registered',
      subtitle: `${hubShortName.trim() || hubName.trim()} (${cleanDistrict}, ${hubState.trim()}) and its HubOS Admin account are ready.`,
      loginEmail: hubEmail.trim().toLowerCase(),
      roleLabel: 'HubOS Admin',
    });
    setHubName('');
    setHubShortName('');
    setHubCode('');
    setHubManagerName('');
    setHubPhone('');
    setHubEmail('');
    setHubPassword('');
    setHubCity('');
    setHubDistrict('');
    setHubPincode('');
    setHubAddress('');
    setHubGstin('');
    setPartnerConsentAccepted(false);
    setRegCaptchaCode(generateCaptchaCode(6));
    setRegCaptchaInput('');
  };

  const handleB2bDealerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    if (!partnerConsentAccepted) {
      setRegError('You must tick the Partner Onboarding & Privacy consent checkbox before submitting.');
      return;
    }
    if (!validateRegCaptchaOrRefresh()) return;
    const cleanDistrict = dealerDistrict.trim();
    const cleanCity = dealerCity.trim() || cleanDistrict;
    const code = dealerCode.trim().toUpperCase() || `B2B-${Math.floor(100 + Math.random() * 900)}`;
    const dealerRes = createB2BDealer({
      code,
      name: dealerName.trim(),
      shortName: dealerShortName.trim() || dealerName.trim(),
      categories: ['smartphones', 'accessories'],
      gstin: dealerGstin.trim().toUpperCase(),
      city: cleanCity,
      district: cleanDistrict,
      state: dealerState.trim(),
      address: dealerAddress.trim(),
      contactPerson: dealerContact.trim(),
      phone: dealerPhone.trim(),
      email: dealerEmail.trim().toLowerCase(),
      creditTermDays: 15,
      paymentModePreferred: 'rtgs_neft',
      bankDetails: {
        bankName: 'ICICI Bank',
        accountHolderName: dealerName.trim(),
        accountNumber: 'Pending KYC Update',
        ifscCode: 'ICIC0000001',
        upiId: `${code.toLowerCase()}@icici`,
      },
      currentOutstanding: 0,
      status: 'active',
      rating: 4.8,
    });

    if (!dealerRes.success) {
      setRegError(dealerRes.message);
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      return;
    }

    const accRes = createHubOrDealerStaffAccount({
      name: dealerContact.trim(),
      email: dealerEmail.trim().toLowerCase(),
      phone: dealerPhone.trim(),
      password: dealerPassword.trim() || 'dealer123',
      role: 'b2b_dealer_admin',
      b2bDealerId: dealerRes.dealer?.id,
      state: dealerState.trim(),
      district: cleanDistrict,
    });

    if (!accRes.success) {
      setRegError(accRes.message);
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      return;
    }

    void recordUserGranularConsent({
      userId: dealerEmail.trim().toLowerCase(),
      userRole: 'b2b_dealer_admin',
      purpose: 'vendor_onboarding',
      isMandatory: true,
      sourceForm: 'partner_portal_b2b_dealer',
      policyType: 'privacy',
      policyVersionLabel: '1.0',
      explicitlyChecked: true,
    }).catch(() => {});
    setRegSuccess({
      title: 'B2B Dealer Registered',
      subtitle: `${dealerShortName.trim() || dealerName.trim()} (${cleanDistrict}, ${dealerState.trim()}) and your B2B Dealer Admin login are ready.`,
      loginEmail: dealerEmail.trim().toLowerCase(),
      roleLabel: 'B2B Dealer Admin',
    });
    setDealerName('');
    setDealerShortName('');
    setDealerCode('');
    setDealerContact('');
    setDealerPhone('');
    setDealerEmail('');
    setDealerPassword('');
    setDealerCity('');
    setDealerDistrict('');
    setDealerAddress('');
    setDealerGstin('');
    setPartnerConsentAccepted(false);
    setRegCaptchaCode(generateCaptchaCode(6));
    setRegCaptchaInput('');
  };

  const handleVendorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    if (!partnerConsentAccepted) {
      setRegError('You must tick the Partner Onboarding & Privacy consent checkbox before submitting.');
      return;
    }
    if (!validateRegCaptchaOrRefresh()) return;
    const cleanName = vendorName.trim();
    const cleanEmail = vendorEmail.trim().toLowerCase();
    const cleanPhone = vendorPhone.trim();
    const cleanDistrict = vendorDistrict.trim();
    const cleanState = vendorState.trim();
    const sellerCode = `SEL-${cleanDistrict.slice(0, 3).toUpperCase() || 'IND'}-${Math.floor(100 + Math.random() * 900)}`;

    const sellerOutletRes = createOutlet({
      code: sellerCode,
      name: cleanName,
      storeType: 'electronics_superstore',
      businessCategoryId: businessCategories[0]?.id || 'bcat_electronics',
      ownershipModel: 'marketplace_seller',
      parentCompany: brandingSettings.brandName,
      ownerName: cleanName,
      ownerPhone: cleanPhone,
      ownerEmail: cleanEmail,
      managerName: cleanName,
      managerPhone: cleanPhone,
      gstin: '',
      address: `${cleanDistrict}, ${cleanState}`,
      city: cleanDistrict,
      district: cleanDistrict,
      state: cleanState,
      pincode: '400001',
      coordinates: { lat: 19.07, lng: 72.87 },
      operatingHours: { open: '09:30 AM', close: '09:30 PM', daysOpen: 'Mon - Sun' },
      holidays: [],
      serviceablePincodes: [],
      deliveryRadiusKm: 15,
      staffCount: 1,
      commissionRate: 8,
      status: 'active',
    });

    if (!sellerOutletRes.success) {
      setRegError(sellerOutletRes.message);
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      return;
    }

    const res = createStoreStaffAccount({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password: vendorPassword.trim() || 'vendor123',
      role: 'vendor',
      outletId: sellerOutletRes.outlet?.id,
      outletName: cleanName,
      state: cleanState,
      district: cleanDistrict,
    });
    if (!res.success) {
      setRegError(res.message);
      setRegCaptchaCode(generateCaptchaCode(6));
      setRegCaptchaInput('');
      return;
    }
    void recordUserGranularConsent({
      userId: cleanEmail,
      userRole: 'vendor',
      purpose: 'vendor_onboarding',
      isMandatory: true,
      sourceForm: 'partner_portal_vendor',
      policyType: 'privacy',
      policyVersionLabel: '1.0',
      explicitlyChecked: true,
    }).catch(() => {});
    setRegSuccess({
      title: 'Seller / Vendor Account Registered',
      subtitle: `Partner login credentials created for ${cleanName} (${cleanDistrict}, ${cleanState}). Select a HubOS facility anytime when raising an FBA request.`,
      loginEmail: cleanEmail,
      roleLabel: 'Vendor / Seller',
    });
    setVendorName('');
    setVendorPhone('');
    setVendorEmail('');
    setVendorPassword('');
    setVendorDistrict('');
    setPartnerConsentAccepted(false);
    setRegCaptchaCode(generateCaptchaCode(6));
    setRegCaptchaInput('');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBackToStorefront}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer shrink-0"
              aria-label="Back to Storefront"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                DB π SAP Partner
              </h1>
              <p className="text-xs text-slate-500 truncate">
                Operational Login &amp; Partner Registration Directory
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleBackToStorefront}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shrink-0"
          >
            Back to Storefront
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* Active Session Resume Strip (if staff/admin is already signed in during session) */}
        {isAuthenticated && currentRole !== 'customer' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Active Operational Session
              </p>
              <p className="text-sm font-bold text-slate-900">
                {currentUser.name} ({currentRole.replace(/_/g, ' ').toUpperCase()})
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResumeDashboard}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => logoutUser()}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}

        {/* OPERATIONAL EMPLOYEE REGISTRATION (ZERO SELF-ROLE SELECTION + KYC & BANK) */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Operational Employee Registration &amp; KYC</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Register personal details, requested working location, KYC documents, and bank payout proof. Official role &amp; access are assigned by HR/Admin during approval.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowEmployeeRegistration(true)}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Register as Employee</span>
          </button>
        </section>

        {/* SECTION 1: STORE & ADMIN MANAGEMENT PORTALS */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <ShieldCheck className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Management &amp; Store Operations
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={openStaffLoginModal}
              className="text-left bg-white border border-slate-200 hover:border-slate-900 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Super Admin Login</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Master console, settings, outlets &amp; approvals
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 group-hover:underline">
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </span>
            </button>

            <button
              type="button"
              onClick={openStaffLoginModal}
              className="text-left bg-white border border-slate-200 hover:border-slate-900 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Store Manager Login</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Orders, store stock, billing &amp; branch dispatch
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 group-hover:underline">
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </span>
            </button>

            <button
              type="button"
              onClick={openStaffLoginModal}
              className="text-left bg-white border border-slate-200 hover:border-slate-900 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Catalogue Manager Login</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Category approvals, SKU catalogue &amp; pricing
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 group-hover:underline">
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('pos_terminal')}
              className="text-left bg-white border border-slate-200 hover:border-slate-900 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <Scan className="w-5 h-5" />
                </div>
                {!(
                  isAuthenticated &&
                  ['pos_user', 'super_admin', 'store_manager', 'outlet_owner'].includes(currentRole)
                ) && (
                  <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    Login Required
                  </span>
                )}
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">POS Counter Terminal</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Walk-in billing, counter pickup &amp; GST receipts (POS User Login required)
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 group-hover:underline">
                {isAuthenticated &&
                ['pos_user', 'super_admin', 'store_manager', 'outlet_owner'].includes(currentRole) ? (
                  <>
                    <span>Open POS Terminal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In to Access POS</span>
                  </>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={openStaffLoginModal}
              className="text-left bg-white border border-slate-200 hover:border-rose-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">StudioOS Portal</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  MahaSale, Campaigns, Homepage CMS, SEO, Theme, Bulk Discounts, Coupons &amp; Executive Chat
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 group-hover:underline">
                <LogIn className="w-3.5 h-3.5" />
                <span>Head &amp; Staff Sign In</span>
              </span>
            </button>
          </div>
        </section>

        {/* SECTION 2: WAREHOUSE & PACKER OPERATIONS */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <Boxes className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Warehouse &amp; Packer Operations (COCO FullfilmentOS &amp; HubOS)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <button
              type="button"
              onClick={() => setActiveModal('wms_packer_login')}
              className="text-left bg-white border border-slate-200 hover:border-emerald-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                <PackageCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Packer Login (Mobile + OTP)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  FullfilmentOS &amp; HubOS packer login with Desk OTP
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 group-hover:underline">
                <LogIn className="w-3.5 h-3.5" />
                <span>Packer Sign In</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPackerOnboarding(true)}
              className="text-left bg-white border border-slate-200 hover:border-emerald-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 text-emerald-700 flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">New Packer Registration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Onboard COCO Store or HubOS packer with KYC docs
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 group-hover:underline">
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register Packer</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('wms_station')}
              className="text-left bg-white border border-slate-200 hover:border-slate-900 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center">
                <Boxes className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">FullfilmentOS</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  COCO Store Supervisor desk, picklists, bin floor map &amp; OTP verification
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 group-hover:underline">
                <span>Open FullfilmentOS</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </section>

        {/* SECTION 3: HUBOS & B2B SUPPLY CHAIN */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <Warehouse className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              HubOS &amp; B2B Supply Chain
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={openStaffLoginModal}
              className="text-left bg-white border border-slate-200 hover:border-amber-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center">
                <Warehouse className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">HubOS Login</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  FBA receiving, Auto-GRN, Pallet putaway &amp; PO fulfillment
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 group-hover:underline">
                <LogIn className="w-3.5 h-3.5" />
                <span>HubOS Sign In</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => resetRegModalState('mother_hub_register')}
              className="text-left bg-white border border-slate-200 hover:border-amber-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">HubOS Registration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Register new HubOS central facility &amp; admin credentials
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 group-hover:underline">
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register HubOS</span>
              </span>
            </button>

            <button
              type="button"
              onClick={openStaffLoginModal}
              className="text-left bg-white border border-slate-200 hover:border-violet-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center">
                <Briefcase className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">B2B Dealer Login</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Distributor procurement, PO acceptance &amp; billing
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 group-hover:underline">
                <LogIn className="w-3.5 h-3.5" />
                <span>Dealer Sign In</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => resetRegModalState('b2b_dealer_register')}
              className="text-left bg-white border border-slate-200 hover:border-violet-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-200 text-violet-700 flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">B2B Dealer Registration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Onboard authorized brand distributor or B2B dealer
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 group-hover:underline">
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register Dealer</span>
              </span>
            </button>
          </div>
        </section>

        {/* SECTION 4: DELIVERY FLEET, STORE FRANCHISE & SELLERS */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <Bike className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Delivery Riders, Store Partners &amp; Sellers
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={openStaffLoginModal}
              className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                <Bike className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delivery Rider Login</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Assigned deliveries, route map, COD &amp; POD
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 group-hover:underline">
                <LogIn className="w-3.5 h-3.5" />
                <span>Rider Sign In</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => resetRegModalState('rider_register')}
              className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">New Rider Registration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Register delivery partner with vehicle, KYC &amp; bank
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 group-hover:underline">
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register Rider</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => resetRegModalState('store_register')}
              className="text-left bg-white border border-slate-200 hover:border-blue-600 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Store Partner Registration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Apply for COCO / FOCO / FOFO franchise store onboarding
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 group-hover:underline">
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register Store</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => resetRegModalState('vendor_register')}
              className="text-left bg-white border border-slate-200 hover:border-slate-900 rounded-2xl p-4 space-y-3 transition cursor-pointer group shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Seller / Vendor Registration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Register marketplace seller or brand supplier account
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 group-hover:underline">
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register Vendor</span>
              </span>
            </button>
          </div>
        </section>
      </main>

      {/* PACKER ONBOARDING OVERLAY */}
      {showPackerOnboarding && (
        <PackerOnboardingManager
          initialMode="new_request"
          onClose={() => setShowPackerOnboarding(false)}
        />
      )}

      {/* REGISTRATION MODALS */}
      {activeRegModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs overflow-y-auto flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <h3 className="text-base font-bold text-slate-900">
                {activeRegModal === 'rider_register' && 'Delivery Rider Registration'}
                {activeRegModal === 'store_register' && 'Store / Franchise Partner Registration'}
                {activeRegModal === 'mother_hub_register' && 'HubOS Partner Registration'}
                {activeRegModal === 'b2b_dealer_register' && 'B2B Dealer Registration'}
                {activeRegModal === 'vendor_register' && 'Seller / Vendor Registration'}
              </h3>
              <button
                type="button"
                onClick={handleCloseRegModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 15.00-Minute Operational Registration Session Timer Bar */}
            {!regSuccess && (() => {
              const regProgressPct = Math.max(
                0,
                Math.min(100, (regSecondsLeft / OPERATIONAL_REG_TIMEOUT_SEC) * 100)
              );
              const isCriticalRegTime = regSecondsLeft <= 30;
              const isWarningRegTime = regSecondsLeft <= 120 && regSecondsLeft > 30;
              return (
                <div
                  className={`px-5 py-2.5 border-b shrink-0 transition-colors ${
                    isCriticalRegTime
                      ? 'bg-rose-600 text-white border-rose-700'
                      : isWarningRegTime
                        ? 'bg-amber-500 text-slate-950 border-amber-600'
                        : 'bg-slate-900 text-white border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold">
                      <Clock className={`w-3.5 h-3.5 ${isCriticalRegTime ? 'animate-pulse' : ''}`} />
                      <span>Operational Registration Timer</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] opacity-80 hidden sm:inline">Max 15.00 min</span>
                      <span className="font-mono font-black text-xs sm:text-sm px-2 py-0.5 rounded-lg bg-black/25">
                        {formatRegTimerMMSS(regSecondsLeft)}
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-black/20 rounded-full overflow-hidden mt-1.5">
                    <div
                      className={`h-full transition-all duration-1000 ease-linear ${
                        isCriticalRegTime
                          ? 'bg-white'
                          : isWarningRegTime
                            ? 'bg-slate-950'
                            : 'bg-emerald-400'
                      }`}
                      style={{ width: `${regProgressPct}%` }}
                    />
                  </div>
                  <p className="text-[10px] opacity-85 mt-1">
                    Complete registration within 15:00 minutes, otherwise all entered fields will reset.
                  </p>
                </div>
              );
            })()}

            <div className="p-5 overflow-y-auto flex-1">
              {regSuccess ? (
                <div className="py-6 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-lg font-bold text-slate-900">Congratulations!</h4>
                    <p className="text-xs sm:text-sm font-semibold text-slate-800">
                      {regSuccess.title}
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      {regSuccess.subtitle}
                    </p>
                  </div>

                  {regSuccess.loginEmail && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-left max-w-sm mx-auto space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Portal Role</span>
                        <span className="font-bold text-slate-900">{regSuccess.roleLabel}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Login ID</span>
                        <span className="font-mono font-bold text-slate-900">{regSuccess.loginEmail}</span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseRegModal();
                        openStaffLoginModal();
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Proceed to Login
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseRegModal}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Close Tab
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {regTimeoutNotice && (
                    <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-start gap-2">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{regTimeoutNotice}</span>
                    </div>
                  )}

                  {regError && (
                    <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{regError}</span>
                    </div>
                  )}

                  {/* 1. RIDER REGISTRATION FORM */}
                  {activeRegModal === 'rider_register' && (
                    <form onSubmit={handleRiderSubmit} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                          <input
                            type="text"
                            required
                            value={riderName}
                            onChange={(e) => setRiderName(e.target.value)}
                            placeholder="e.g. Suresh Yadav"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number *</label>
                          <input
                            type="tel"
                            required
                            value={riderPhone}
                            onChange={(e) => setRiderPhone(e.target.value)}
                            placeholder="+91 98XXXXXXXX"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Email ID *</label>
                          <input
                            type="email"
                            required
                            value={riderEmail}
                            onChange={(e) => setRiderEmail(e.target.value)}
                            placeholder="rider@example.com"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
                          <input
                            type="password"
                            required
                            value={riderPassword}
                            onChange={(e) => setRiderPassword(e.target.value)}
                            placeholder="Create password"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle Number *</label>
                        <input
                          type="text"
                          required
                          value={riderVehicleNo}
                          onChange={(e) => setRiderVehicleNo(e.target.value)}
                          placeholder="MH 48 AB 1234"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">State Name *</label>
                          <select
                            required
                            value={riderState}
                            onChange={(e) => setRiderState(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          >
                            {INDIAN_STATES_AND_UTS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">District Name *</label>
                          <input
                            type="text"
                            required
                            value={riderDistrict}
                            onChange={(e) => setRiderDistrict(e.target.value)}
                            placeholder="e.g. Palghar"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Aadhaar Number *</label>
                          <input
                            type="text"
                            required
                            value={riderAadhar}
                            onChange={(e) => setRiderAadhar(e.target.value)}
                            placeholder="12-digit Aadhaar"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">PAN Number *</label>
                          <input
                            type="text"
                            required
                            value={riderPan}
                            onChange={(e) => setRiderPan(e.target.value.toUpperCase())}
                            placeholder="ABCDE1234F"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Account No *</label>
                          <input
                            type="text"
                            required
                            value={riderBankAcc}
                            onChange={(e) => setRiderBankAcc(e.target.value)}
                            placeholder="Account number"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC Code *</label>
                          <input
                            type="text"
                            required
                            value={riderIfsc}
                            onChange={(e) => setRiderIfsc(e.target.value.toUpperCase())}
                            placeholder="HDFC0001234"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <HandwrittenCaptcha
                        captchaCode={regCaptchaCode}
                        value={regCaptchaInput}
                        onChange={(val) => {
                          setRegCaptchaInput(val);
                          if (regCaptchaError) setRegCaptchaError(null);
                        }}
                        onRefresh={handleManualRegCaptchaRefresh}
                        error={regCaptchaError}
                      />

                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-teal-50/70 border border-teal-200 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={partnerConsentAccepted}
                          onChange={(e) => {
                            setPartnerConsentAccepted(e.target.checked);
                            if (e.target.checked) setRegError(null);
                          }}
                          required
                          className="mt-0.5 w-4 h-4 accent-teal-600 cursor-pointer shrink-0"
                        />
                        <span className="text-[11px] text-slate-700 leading-relaxed">
                          I explicitly consent to Javed Electronics processing my KYC details (Aadhaar
                          is stored in masked last-4 format only, plus PAN and bank payout details)
                          for rider identity verification, statutory compliance, and delivery payout
                          settlements in accordance with the Privacy Policy and Terms &amp; Conditions.
                        </span>
                      </label>

                      <div className="pt-2 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCloseRegModal}
                          className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!partnerConsentAccepted}
                          className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
                        >
                          Submit Rider Registration
                        </button>
                      </div>
                    </form>
                  )}

                  {/* 2. STORE PARTNER REGISTRATION FORM */}
                  {activeRegModal === 'store_register' && (
                    <form onSubmit={handleStoreSubmit} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Store Name *</label>
                          <input
                            type="text"
                            required
                            value={storeName}
                            onChange={(e) => setStoreName(e.target.value)}
                            placeholder="e.g. Virar West Express Store"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Owner / Manager Name *</label>
                          <input
                            type="text"
                            required
                            value={storeOwnerName}
                            onChange={(e) => setStoreOwnerName(e.target.value)}
                            placeholder="Full name"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Ownership Model *</label>
                          <select
                            value={storeOwnership}
                            onChange={(e) => setStoreOwnership(e.target.value as OutletOwnershipModelType)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          >
                            <option value="FOFO">FOFO (Franchise Owned Franchise Operated — No Rider COD)</option>
                            <option value="COFO">COFO (Company Owned Franchise Operated — No Rider COD)</option>
                            <option value="FOCO">FOCO (Franchise Owned Company Operated — No Rider COD)</option>
                            <option value="COCO">COCO (Company Owned Company Operated)</option>
                            <option value="dealer">Authorized Dealer</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Store Type *</label>
                          <select
                            value={storeType}
                            onChange={(e) => setStoreType(e.target.value as StoreType)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          >
                            <option value="electronics_superstore">Electronics Superstore</option>
                            <option value="grocery">Grocery Store</option>
                            <option value="pharma">Pharma Store</option>
                            <option value="cafe_kitchen">Cafe / Kitchen</option>
                            <option value="fruits_veg_dairy">Fruits, Veg &amp; Dairy</option>
                            <option value="service_provider">Service Provider</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile *</label>
                          <input
                            type="tel"
                            required
                            value={storePhone}
                            onChange={(e) => setStorePhone(e.target.value)}
                            placeholder="+91 98XXXXXXXX"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
                          <input
                            type="email"
                            required
                            value={storeEmail}
                            onChange={(e) => setStoreEmail(e.target.value)}
                            placeholder="store@example.com"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Login Password *</label>
                          <input
                            type="password"
                            required
                            value={storePassword}
                            onChange={(e) => setStorePassword(e.target.value)}
                            placeholder="Create password"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">State Name *</label>
                          <select
                            required
                            value={storeState}
                            onChange={(e) => setStoreState(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          >
                            {INDIAN_STATES_AND_UTS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">District Name *</label>
                          <input
                            type="text"
                            required
                            value={storeDistrict}
                            onChange={(e) => setStoreDistrict(e.target.value)}
                            placeholder="e.g. Palghar"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                          <input
                            type="text"
                            required
                            value={storeCity}
                            onChange={(e) => setStoreCity(e.target.value)}
                            placeholder="Virar"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">PIN Code *</label>
                          <input
                            type="text"
                            required
                            value={storePincode}
                            onChange={(e) => setStorePincode(e.target.value)}
                            placeholder="401303"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Full Store Address *</label>
                        <input
                          type="text"
                          required
                          value={storeAddress}
                          onChange={(e) => setStoreAddress(e.target.value)}
                          placeholder="Shop No, Building, Landmark"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN *</label>
                          <input
                            type="text"
                            required
                            value={storeGstin}
                            onChange={(e) => setStoreGstin(e.target.value.toUpperCase())}
                            placeholder="27ABCDE1234F1Z5"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">PAN Number *</label>
                          <input
                            type="text"
                            required
                            value={storePan}
                            onChange={(e) => setStorePan(e.target.value.toUpperCase())}
                            placeholder="ABCDE1234F"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <HandwrittenCaptcha
                        captchaCode={regCaptchaCode}
                        value={regCaptchaInput}
                        onChange={(val) => {
                          setRegCaptchaInput(val);
                          if (regCaptchaError) setRegCaptchaError(null);
                        }}
                        onRefresh={handleManualRegCaptchaRefresh}
                        error={regCaptchaError}
                      />

                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={partnerConsentAccepted}
                          onChange={(e) => {
                            setPartnerConsentAccepted(e.target.checked);
                            if (e.target.checked) setRegError(null);
                          }}
                          required
                          className="mt-0.5 w-4 h-4 accent-blue-600 cursor-pointer shrink-0"
                        />
                        <span className="text-[11px] text-slate-700 leading-relaxed">
                          I confirm the submitted store business/GSTIN/PAN details are accurate and
                          consent to processing for store onboarding, statutory GST compliance, and
                          payout settlements under Javed Electronics&apos; Terms &amp; Privacy Policy.
                        </span>
                      </label>

                      <div className="pt-2 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCloseRegModal}
                          className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!partnerConsentAccepted}
                          className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
                        >
                          Submit Store Registration
                        </button>
                      </div>
                    </form>
                  )}

                  {/* 3. MOTHER HUB REGISTRATION FORM */}
                  {activeRegModal === 'mother_hub_register' && (
                    <form onSubmit={handleMotherHubSubmit} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">HubOS Facility Name *</label>
                          <input
                            type="text"
                            required
                            value={hubName}
                            onChange={(e) => setHubName(e.target.value)}
                            placeholder="e.g. Vasai Central HubOS"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Hub Code</label>
                          <input
                            type="text"
                            value={hubCode}
                            onChange={(e) => setHubCode(e.target.value.toUpperCase())}
                            placeholder="MH-VAS-01"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Short Name *</label>
                          <input
                            type="text"
                            required
                            value={hubShortName}
                            onChange={(e) => setHubShortName(e.target.value)}
                            placeholder="Vasai Central Hub"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Hub Manager Name *</label>
                          <input
                            type="text"
                            required
                            value={hubManagerName}
                            onChange={(e) => setHubManagerName(e.target.value)}
                            placeholder="Full name"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile *</label>
                          <input
                            type="tel"
                            required
                            value={hubPhone}
                            onChange={(e) => setHubPhone(e.target.value)}
                            placeholder="+91 98XXXXXXXX"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Email *</label>
                          <input
                            type="email"
                            required
                            value={hubEmail}
                            onChange={(e) => setHubEmail(e.target.value)}
                            placeholder="hub@example.com"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
                          <input
                            type="password"
                            required
                            value={hubPassword}
                            onChange={(e) => setHubPassword(e.target.value)}
                            placeholder="Create password"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">State Name *</label>
                          <select
                            required
                            value={hubState}
                            onChange={(e) => setHubState(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          >
                            {INDIAN_STATES_AND_UTS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">District Name *</label>
                          <input
                            type="text"
                            required
                            value={hubDistrict}
                            onChange={(e) => setHubDistrict(e.target.value)}
                            placeholder="e.g. Palghar"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                          <input
                            type="text"
                            required
                            value={hubCity}
                            onChange={(e) => setHubCity(e.target.value)}
                            placeholder="Vasai"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">PIN Code *</label>
                          <input
                            type="text"
                            required
                            value={hubPincode}
                            onChange={(e) => setHubPincode(e.target.value)}
                            placeholder="401202"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN *</label>
                          <input
                            type="text"
                            required
                            value={hubGstin}
                            onChange={(e) => setHubGstin(e.target.value.toUpperCase())}
                            placeholder="27ABCDE1234F1Z5"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Warehouse Address *</label>
                        <input
                          type="text"
                          required
                          value={hubAddress}
                          onChange={(e) => setHubAddress(e.target.value)}
                          placeholder="Logistics park / industrial plot address"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                        />
                      </div>

                      <HandwrittenCaptcha
                        captchaCode={regCaptchaCode}
                        value={regCaptchaInput}
                        onChange={(val) => {
                          setRegCaptchaInput(val);
                          if (regCaptchaError) setRegCaptchaError(null);
                        }}
                        onRefresh={handleManualRegCaptchaRefresh}
                        error={regCaptchaError}
                      />

                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={partnerConsentAccepted}
                          onChange={(e) => {
                            setPartnerConsentAccepted(e.target.checked);
                            if (e.target.checked) setRegError(null);
                          }}
                          required
                          className="mt-0.5 w-4 h-4 accent-amber-600 cursor-pointer shrink-0"
                        />
                        <span className="text-[11px] text-slate-700 leading-relaxed">
                          I confirm the facility details and consent to Javed Electronics processing
                          business and contact records for HubOS onboarding and logistics operations
                          under the Terms &amp; Privacy Policy.
                        </span>
                      </label>

                      <div className="pt-2 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCloseRegModal}
                          className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!partnerConsentAccepted}
                          className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
                        >
                          Register HubOS Facility
                        </button>
                      </div>
                    </form>
                  )}

                  {/* 4. B2B DEALER REGISTRATION FORM */}
                  {activeRegModal === 'b2b_dealer_register' && (
                    <form onSubmit={handleB2bDealerSubmit} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Company / Dealer Name *</label>
                          <input
                            type="text"
                            required
                            value={dealerName}
                            onChange={(e) => setDealerName(e.target.value)}
                            placeholder="e.g. Western Electronics Distributors"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Dealer Code</label>
                          <input
                            type="text"
                            value={dealerCode}
                            onChange={(e) => setDealerCode(e.target.value.toUpperCase())}
                            placeholder="B2B-WST-01"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Short Name *</label>
                          <input
                            type="text"
                            required
                            value={dealerShortName}
                            onChange={(e) => setDealerShortName(e.target.value)}
                            placeholder="Western DC"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person *</label>
                          <input
                            type="text"
                            required
                            value={dealerContact}
                            onChange={(e) => setDealerContact(e.target.value)}
                            placeholder="Full name"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile *</label>
                          <input
                            type="tel"
                            required
                            value={dealerPhone}
                            onChange={(e) => setDealerPhone(e.target.value)}
                            placeholder="+91 98XXXXXXXX"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
                          <input
                            type="email"
                            required
                            value={dealerEmail}
                            onChange={(e) => setDealerEmail(e.target.value)}
                            placeholder="dealer@example.com"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
                          <input
                            type="password"
                            required
                            value={dealerPassword}
                            onChange={(e) => setDealerPassword(e.target.value)}
                            placeholder="Create password"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">State Name *</label>
                          <select
                            required
                            value={dealerState}
                            onChange={(e) => setDealerState(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          >
                            {INDIAN_STATES_AND_UTS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">District Name *</label>
                          <input
                            type="text"
                            required
                            value={dealerDistrict}
                            onChange={(e) => setDealerDistrict(e.target.value)}
                            placeholder="e.g. Mumbai Suburban"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                          <input
                            type="text"
                            required
                            value={dealerCity}
                            onChange={(e) => setDealerCity(e.target.value)}
                            placeholder="Mumbai"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN *</label>
                          <input
                            type="text"
                            required
                            value={dealerGstin}
                            onChange={(e) => setDealerGstin(e.target.value.toUpperCase())}
                            placeholder="27ABCDE1234F1Z5"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Office / Depot Address *</label>
                        <input
                          type="text"
                          required
                          value={dealerAddress}
                          onChange={(e) => setDealerAddress(e.target.value)}
                          placeholder="Full address"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                        />
                      </div>

                      <HandwrittenCaptcha
                        captchaCode={regCaptchaCode}
                        value={regCaptchaInput}
                        onChange={(val) => {
                          setRegCaptchaInput(val);
                          if (regCaptchaError) setRegCaptchaError(null);
                        }}
                        onRefresh={handleManualRegCaptchaRefresh}
                        error={regCaptchaError}
                      />

                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-violet-50/70 border border-violet-200 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={partnerConsentAccepted}
                          onChange={(e) => {
                            setPartnerConsentAccepted(e.target.checked);
                            if (e.target.checked) setRegError(null);
                          }}
                          required
                          className="mt-0.5 w-4 h-4 accent-violet-600 cursor-pointer shrink-0"
                        />
                        <span className="text-[11px] text-slate-700 leading-relaxed">
                          I consent to Javed Electronics processing our B2B company, GSTIN, and
                          authorized contact details for dealer onboarding, procurement billing, and
                          compliance verification under the Terms &amp; Privacy Policy.
                        </span>
                      </label>

                      <div className="pt-2 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCloseRegModal}
                          className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!partnerConsentAccepted}
                          className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
                        >
                          Register B2B Dealer
                        </button>
                      </div>
                    </form>
                  )}

                  {/* 5. VENDOR / SELLER REGISTRATION FORM */}
                  {activeRegModal === 'vendor_register' && (
                    <form onSubmit={handleVendorSubmit} className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Seller / Business Name *</label>
                        <input
                          type="text"
                          required
                          value={vendorName}
                          onChange={(e) => setVendorName(e.target.value)}
                          placeholder="e.g. Prime Tech Suppliers"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile *</label>
                          <input
                            type="tel"
                            required
                            value={vendorPhone}
                            onChange={(e) => setVendorPhone(e.target.value)}
                            placeholder="+91 98XXXXXXXX"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
                          <input
                            type="email"
                            required
                            value={vendorEmail}
                            onChange={(e) => setVendorEmail(e.target.value)}
                            placeholder="vendor@example.com"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
                        <input
                          type="password"
                          required
                          value={vendorPassword}
                          onChange={(e) => setVendorPassword(e.target.value)}
                          placeholder="Create password"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">State Name *</label>
                          <select
                            required
                            value={vendorState}
                            onChange={(e) => setVendorState(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          >
                            {INDIAN_STATES_AND_UTS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">District Name *</label>
                          <input
                            type="text"
                            required
                            value={vendorDistrict}
                            onChange={(e) => setVendorDistrict(e.target.value)}
                            placeholder="e.g. Lucknow"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        You can select a HubOS facility anytime later if you choose to send inventory for FBA.
                      </p>
                      <HandwrittenCaptcha
                        captchaCode={regCaptchaCode}
                        value={regCaptchaInput}
                        onChange={(val) => {
                          setRegCaptchaInput(val);
                          if (regCaptchaError) setRegCaptchaError(null);
                        }}
                        onRefresh={handleManualRegCaptchaRefresh}
                        error={regCaptchaError}
                      />

                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-100 border border-slate-200 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={partnerConsentAccepted}
                          onChange={(e) => {
                            setPartnerConsentAccepted(e.target.checked);
                            if (e.target.checked) setRegError(null);
                          }}
                          required
                          className="mt-0.5 w-4 h-4 accent-slate-900 cursor-pointer shrink-0"
                        />
                        <span className="text-[11px] text-slate-700 leading-relaxed">
                          I consent to Javed Electronics processing my seller business and contact
                          details for marketplace onboarding, statutory consumer disclosures, and
                          payout settlements under the Terms &amp; Privacy Policy.
                        </span>
                      </label>

                      <div className="pt-2 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCloseRegModal}
                          className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!partnerConsentAccepted}
                          className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
                        >
                          Register Vendor
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
      <OperationalEmployeeRegistrationModal
        isOpen={showEmployeeRegistration}
        onClose={() => setShowEmployeeRegistration(false)}
        stores={outlets.map((o) => ({ id: o.id, name: o.name, city: o.city }))}
      />
    </div>
  );
};
