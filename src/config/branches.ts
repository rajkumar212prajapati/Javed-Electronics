/**
 * Centralized Multi-Branch Configuration — Single Source of Truth
 * Eliminates hardcoded Lucknow vs. Nalasopara location/contact mismatches across
 * frontend UI, backend AI prompts, Shiprocket pickup defaults, and GST invoices.
 */

export interface BranchDefinition {
  id: string;
  code: string;
  name: string;
  shortName: string;
  region: string;
  ownershipModel: 'COCO' | 'FOFO' | 'MOTHER_HUB' | 'DARK_STORE';
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  gstin: string;
  shiprocketPickupLocation: string;
  businessHours: string;
  minHomeDeliveryOrderValue: number;
  serviceablePincodes: string[];
  isHeadquarters: boolean;
  isActive: boolean;
}

export const CENTRALIZED_BRANCHES: BranchDefinition[] = [
  {
    id: 'branch_nalasopara_hq',
    code: 'JE-MMR-01',
    name: 'Javed Electronics Flagship HQ (Nalasopara East)',
    shortName: 'Nalasopara HQ',
    region: 'Mumbai MMR',
    ownershipModel: 'COCO',
    addressLine: 'Shop No. 12, Central Market Road, Near Railway Station, Nalasopara East',
    city: 'Palghar',
    state: 'Maharashtra',
    pincode: '401209',
    phone: '+91-9876543210',
    whatsappNumber: '919876543210',
    email: 'support@javed-electronics.in',
    gstin: '27AAACJ1234F1Z5',
    shiprocketPickupLocation: 'Javed Electronics Nalasopara HQ',
    businessHours: 'Mon - Sun: 10:00 AM - 09:30 PM',
    minHomeDeliveryOrderValue: 499,
    serviceablePincodes: ['401209', '401203', '401202', '401201', '401303', '401305', '401208'],
    isHeadquarters: true,
    isActive: true,
  },
  {
    id: 'branch_vasai_west',
    code: 'JE-MMR-02',
    name: 'Javed Electronics Vasai West Express Hub',
    shortName: 'Vasai West',
    region: 'Mumbai MMR',
    ownershipModel: 'COCO',
    addressLine: 'Ground Floor, Ambadi Road, Vasai West',
    city: 'Palghar',
    state: 'Maharashtra',
    pincode: '401202',
    phone: '+91-9876543211',
    whatsappNumber: '919876543210',
    email: 'vasai@javed-electronics.in',
    gstin: '27AAACJ1234F1Z5',
    shiprocketPickupLocation: 'Javed Electronics Vasai Hub',
    businessHours: 'Mon - Sun: 10:00 AM - 09:30 PM',
    minHomeDeliveryOrderValue: 499,
    serviceablePincodes: ['401202', '401201', '401207', '401208'],
    isHeadquarters: false,
    isActive: true,
  },
  {
    id: 'branch_virar_east',
    code: 'JE-MMR-03',
    name: 'Javed Electronics Virar Tech Point',
    shortName: 'Virar Hub',
    region: 'Mumbai MMR',
    ownershipModel: 'FOFO',
    addressLine: 'Station Road, Near Viva College, Virar West',
    city: 'Palghar',
    state: 'Maharashtra',
    pincode: '401303',
    phone: '+91-9876543212',
    whatsappNumber: '919876543210',
    email: 'virar@javed-electronics.in',
    gstin: '27AAACJ1234F1Z5',
    shiprocketPickupLocation: 'Javed Electronics Virar Point',
    businessHours: 'Mon - Sun: 10:00 AM - 09:00 PM',
    minHomeDeliveryOrderValue: 499,
    serviceablePincodes: ['401303', '401305', '401301'],
    isHeadquarters: false,
    isActive: true,
  },
];

export const PRIMARY_BRANCH: BranchDefinition =
  CENTRALIZED_BRANCHES.find((b) => b.isHeadquarters) || CENTRALIZED_BRANCHES[0];

export function getBranchById(branchId?: string | null): BranchDefinition {
  if (!branchId) return PRIMARY_BRANCH;
  return CENTRALIZED_BRANCHES.find((b) => b.id === branchId || b.code === branchId) || PRIMARY_BRANCH;
}

export function findBranchByPincode(pincode: string): BranchDefinition | null {
  const clean = String(pincode || '').replace(/\D/g, '');
  if (clean.length !== 6) return null;
  const exactHub = CENTRALIZED_BRANCHES.find((b) => b.isActive && b.pincode === clean);
  if (exactHub) return exactHub;
  return CENTRALIZED_BRANCHES.find((b) => b.isActive && b.serviceablePincodes.includes(clean)) || null;
}

export function getAllServiceablePincodes(): string[] {
  const set = new Set<string>();
  for (const branch of CENTRALIZED_BRANCHES) {
    if (!branch.isActive) continue;
    for (const pin of branch.serviceablePincodes) {
      set.add(pin);
    }
  }
  return Array.from(set);
}
