import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getRuntimeDataDir } from './runtimePaths.ts';
import {
  HELP_SUPPORT_REASONS,
  SUGGESTION_REASONS,
  type CreateSupportInquiryPayload,
  type PublicTrackedSupportInquiry,
  type SupportInquiryRecord,
  type SupportInquiryStatus,
  type SupportInquiryType,
} from '../types/supportInquiry.ts';

interface SupportInquiryStore {
  sequence: number;
  inquiries: SupportInquiryRecord[];
}

const VALID_TYPES = new Set<SupportInquiryType>(['help_support', 'suggestion']);
const VALID_STATUSES = new Set<SupportInquiryStatus>(['open', 'in_review', 'resolved', 'closed']);
const ALL_VALID_REASONS = new Set<string>([
  ...HELP_SUPPORT_REASONS,
  ...SUGGESTION_REASONS,
]);

let memoryStore: SupportInquiryStore | null = null;

function getStoreFilePath(): string {
  return path.join(getRuntimeDataDir(), 'support-inquiries.json');
}

function loadStore(): SupportInquiryStore {
  if (memoryStore) return memoryStore;
  const filePath = getStoreFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && Array.isArray(parsed.inquiries)) {
        memoryStore = {
          sequence: typeof parsed.sequence === 'number' && parsed.sequence >= 1000 ? parsed.sequence : 1000 + parsed.inquiries.length,
          inquiries: parsed.inquiries,
        };
        return memoryStore;
      }
    }
  } catch {
    // Fallback cleanly to fresh in-memory store
  }
  memoryStore = { sequence: 1000, inquiries: [] };
  return memoryStore;
}

function persistStore(store: SupportInquiryStore): void {
  memoryStore = store;
  const filePath = getStoreFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // Ephemeral fallback on read-only serverless environments
  }
}

function normalizeMobile(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function maskMobile(mobile: string): string {
  if (mobile.length < 4) return '******';
  return `${mobile.slice(0, 2)}******${mobile.slice(-2)}`;
}

function nameInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Customer';
  if (parts.length === 1) return `${parts[0].slice(0, 1).toUpperCase()}***`;
  return `${parts[0]} ${parts[parts.length - 1].slice(0, 1).toUpperCase()}.`;
}

export function createSupportInquiry(
  payload: CreateSupportInquiryPayload & { ipAddress?: string }
): SupportInquiryRecord {
  const inquiryType: SupportInquiryType = VALID_TYPES.has(payload.inquiryType)
    ? payload.inquiryType
    : 'help_support';

  const fullName = String(payload.fullName || '').trim().replace(/\s+/g, ' ');
  if (fullName.length < 2 || fullName.length > 100) {
    throw new Error('Please enter your full name (2 to 100 characters).');
  }

  const mobileNumber = normalizeMobile(payload.mobileNumber);
  if (!/^[6-9]\d{9}$/.test(mobileNumber)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number.');
  }

  const rawEmail = String(payload.email || '').trim().toLowerCase();
  let email: string | undefined;
  if (rawEmail) {
    if (rawEmail.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawEmail)) {
      throw new Error('Please enter a valid email address or leave it blank.');
    }
    email = rawEmail;
  }

  const rawOrderId = String(payload.orderId || '').trim().toUpperCase();
  let orderId: string | undefined;
  if (rawOrderId) {
    if (rawOrderId.length > 50 || !/^[A-Z0-9#/_ -]+$/.test(rawOrderId)) {
      throw new Error('Order ID may only contain letters, numbers, dashes, or slashes.');
    }
    orderId = rawOrderId;
  }

  const reason = String(payload.reason || '').trim();
  if (!reason || reason.length > 100 || !ALL_VALID_REASONS.has(reason)) {
    throw new Error('Please select a valid reason for contact.');
  }

  const message = String(payload.message || '').trim();
  if (message.length < 5 || message.length > 2000) {
    throw new Error('Please provide brief details about your request or suggestion (5 to 2000 characters).');
  }

  const store = loadStore();
  store.sequence += 1;
  const year = new Date().getFullYear();
  const prefix = inquiryType === 'suggestion' ? 'SUG' : 'SUP';
  const referenceId = `${prefix}-${year}-${store.sequence}`;
  const now = new Date().toISOString();

  const record: SupportInquiryRecord = {
    id: `inq_${crypto.randomBytes(6).toString('hex')}`,
    referenceId,
    inquiryType,
    userId: payload.userId ? String(payload.userId).trim().slice(0, 80) : null,
    fullName,
    mobileNumber,
    ...(email ? { email } : {}),
    ...(orderId ? { orderId } : {}),
    reason,
    message,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };

  store.inquiries.unshift(record);
  if (store.inquiries.length > 2000) {
    store.inquiries = store.inquiries.slice(0, 2000);
  }
  persistStore(store);
  return record;
}

export function trackSupportInquiryPublic(referenceIdRaw: string): PublicTrackedSupportInquiry | null {
  const ref = String(referenceIdRaw || '').trim().toUpperCase();
  if (!ref || ref.length > 40) return null;
  const store = loadStore();
  const found = store.inquiries.find((item) => item.referenceId.toUpperCase() === ref);
  if (!found) return null;
  return {
    referenceId: found.referenceId,
    inquiryType: found.inquiryType,
    fullNameInitials: nameInitials(found.fullName),
    maskedMobile: maskMobile(found.mobileNumber),
    orderId: found.orderId,
    reason: found.reason,
    status: found.status,
    adminNotes: found.adminNotes,
    createdAt: found.createdAt,
    updatedAt: found.updatedAt,
  };
}

export function listSupportInquiriesAdmin(filters?: {
  inquiryType?: string;
  status?: string;
  search?: string;
}): SupportInquiryRecord[] {
  const store = loadStore();
  const typeFilter = (filters?.inquiryType || '').trim().toLowerCase();
  const statusFilter = (filters?.status || '').trim().toLowerCase();
  const search = (filters?.search || '').trim().toLowerCase();

  return store.inquiries.filter((item) => {
    if (typeFilter && item.inquiryType !== typeFilter) return false;
    if (statusFilter && item.status !== statusFilter) return false;
    if (search) {
      const hay = `${item.referenceId} ${item.fullName} ${item.mobileNumber} ${item.email || ''} ${item.orderId || ''} ${item.reason} ${item.message}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

export function updateSupportInquiryAdmin(
  id: string,
  updates: { status?: SupportInquiryStatus; adminNotes?: string }
): SupportInquiryRecord {
  const store = loadStore();
  const idx = store.inquiries.findIndex((item) => item.id === id || item.referenceId === id);
  if (idx === -1) {
    throw new Error('Support inquiry not found.');
  }
  const existing = store.inquiries[idx];
  const nextStatus: SupportInquiryStatus =
    updates.status && VALID_STATUSES.has(updates.status) ? updates.status : existing.status;
  const nextNotes =
    updates.adminNotes !== undefined
      ? String(updates.adminNotes).trim().slice(0, 1000) || undefined
      : existing.adminNotes;

  const updated: SupportInquiryRecord = {
    ...existing,
    status: nextStatus,
    adminNotes: nextNotes,
    updatedAt: new Date().toISOString(),
  };
  store.inquiries[idx] = updated;
  persistStore(store);
  return updated;
}
