import type {
  CreateSupportInquiryPayload,
  PublicTrackedSupportInquiry,
  SupportInquiryRecord,
} from '../types/supportInquiry';

const LOCAL_HISTORY_KEY = 'je_customer_support_inquiries_v1';

export function loadLocalSupportHistory(): SupportInquiryRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalSupportHistory(records: SupportInquiryRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(records.slice(0, 20)));
  } catch {
    // Ignore storage quota issues
  }
}

export async function submitSupportInquiryApi(
  payload: CreateSupportInquiryPayload
): Promise<SupportInquiryRecord> {
  const res = await fetch('/api/support-inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok || !data?.inquiry) {
    throw new Error(data?.error || 'Unable to submit your request right now. Please try again.');
  }
  const inquiry = data.inquiry as SupportInquiryRecord;
  const existing = loadLocalSupportHistory().filter((r) => r.referenceId !== inquiry.referenceId);
  saveLocalSupportHistory([inquiry, ...existing]);
  return inquiry;
}

export async function trackSupportInquiryApi(
  referenceId: string
): Promise<PublicTrackedSupportInquiry> {
  const cleanRef = encodeURIComponent(referenceId.trim().toUpperCase());
  const res = await fetch(`/api/support-inquiries/track/${cleanRef}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok || !data?.inquiry) {
    throw new Error(data?.error || 'Reference ID not found. Please check and try again.');
  }
  return data.inquiry as PublicTrackedSupportInquiry;
}
