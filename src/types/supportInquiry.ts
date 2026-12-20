export type SupportInquiryType = 'help_support' | 'suggestion';

export type SupportInquiryStatus = 'open' | 'in_review' | 'resolved' | 'closed';

export const HELP_SUPPORT_REASONS = [
  'Order Status & Delivery Delay',
  'Product Issue, Defect or Damage',
  'Return, Replacement or Refund Help',
  'Payment, UPI or Invoice / GST Query',
  'Warranty or Doorstep Repair Support',
  'Product Enquiry or Bulk Order Quote',
  'Account or Login Assistance',
  'Other Support Request',
] as const;

export const SUGGESTION_REASONS = [
  'New Product or Brand Request',
  'Website / App Experience Improvement',
  'Delivery Coverage or New PIN Code Request',
  'Pricing, Offers or Combo Suggestion',
  'Store Experience & Staff Feedback',
  'Service Store Improvement Idea',
  'Other Suggestion / Feedback',
] as const;

export interface SupportInquiryRecord {
  id: string;
  referenceId: string;
  inquiryType: SupportInquiryType;
  userId: string | null;
  fullName: string;
  mobileNumber: string;
  email?: string;
  orderId?: string;
  reason: string;
  message: string;
  status: SupportInquiryStatus;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicTrackedSupportInquiry {
  referenceId: string;
  inquiryType: SupportInquiryType;
  fullNameInitials: string;
  maskedMobile: string;
  orderId?: string;
  reason: string;
  status: SupportInquiryStatus;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupportInquiryPayload {
  inquiryType: SupportInquiryType;
  userId?: string | null;
  fullName: string;
  mobileNumber: string;
  email?: string;
  orderId?: string;
  reason: string;
  message: string;
}
