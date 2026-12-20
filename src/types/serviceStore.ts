export type ActiveStoreMode = 'sale' | 'service' | 'pickup';

export interface ServiceSubCategory {
  id: string;
  name: string;
  defaultBasicCharge: number;
  adminCommissionPercent?: number; // Optional subcategory-level override; falls back to category adminCommissionPercent
}

export interface ServiceCategoryItem {
  id: string;
  name: string;
  description: string;
  adminCommissionPercent: number; // Admin platform commission % based on Service Category
  adminFixedFee?: number; // Optional flat admin fee per closed service job
  subCategories: ServiceSubCategory[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface ServiceListing {
  id: string;
  providerId: string;
  providerName: string;
  providerPhone: string;
  outletId?: string;
  outletName?: string;
  categoryId: string;
  categoryName: string;
  subCategoryId: string;
  subCategoryName: string;
  title: string;
  description: string;
  basicCharge: number;
  warrantyDays: number; // 0 = No Warranty
  termsAndConditions: string;
  serviceArea: string;
  estimatedVisitTime: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ServiceRequestStatus =
  | 'submitted'
  | 'accepted'
  | 'rejected'
  | 'quotation_sent'
  | 'quotation_accepted'
  | 'service_completed'
  | 'customer_paid'
  | 'closed'
  | 'reopened'
  | 'permanently_closed';

export interface ServiceQuotationLineItem {
  id: string;
  label: string;
  amount: number;
  type: 'labor' | 'part' | 'visit';
}

export interface ServiceQuotation {
  items: ServiceQuotationLineItem[];
  basicChargeAdjusted: boolean;
  totalAmount: number;
  warrantyDays: number; // 0 = No Warranty
  notes: string;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  acceptedAt?: string;
}

export interface ServiceInvoice {
  invoiceNumber: string;
  generatedAt: string;
  generatedBy: string;
  providerName: string;
  providerPhone: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  productName: string;
  items: ServiceQuotationLineItem[];
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  totalAmount: number;
  warrantyDays: number;
  paymentStatus: 'unpaid' | 'paid';
  paymentMethod?: 'upi' | 'cash' | 'card' | 'online';
  adminCommissionPercent?: number;
  adminCommissionAmount?: number;
  providerNetPayout?: number;
  notes?: string;
}

export interface ServicePaymentRecord {
  amount: number;
  method: 'upi' | 'cash' | 'card' | 'online';
  referenceId?: string;
  paidByCustomerAt: string;
  collectedByProviderAt?: string;
  collectedByName?: string;
  adminCommissionPercent?: number;
  adminCommissionAmount?: number;
  providerNetPayout?: number;
}

export interface ServiceTimelineEvent {
  id: string;
  status: ServiceRequestStatus;
  title: string;
  note?: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

export interface ServiceReopenEntry {
  reopenedAt: string;
  reason: string;
  resolvedAt?: string;
}

export interface ServiceRequest {
  id: string;
  serviceListingId?: string;
  serviceTitle: string;
  categoryId: string;
  categoryName: string;
  subCategoryId: string;
  subCategoryName: string;
  productName: string;
  issueDescription: string;
  basicCharge: number;
  termsAccepted: boolean;
  termsAcceptedAt: string;
  termsTextSnapshot: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerAddress: string;
  customerPincode: string;
  providerId: string;
  providerName: string;
  providerPhone: string;
  outletId?: string;
  assignedServiceManId?: string;
  assignedServiceManName?: string;
  assignedServiceManPhone?: string;
  status: ServiceRequestStatus;
  rejectionReason?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  quotation?: ServiceQuotation;
  invoice?: ServiceInvoice;
  payment?: ServicePaymentRecord;
  warrantyDays: number;
  closedAt?: string;
  warrantyExpiresAt?: string;
  reopenCount: number;
  reopenHistory?: ServiceReopenEntry[];
  timeline: ServiceTimelineEvent[];
  createdAt: string;
  updatedAt: string;
}
