// Shared formatting helpers for Dark Store Expansion, Investment & Franchise Planning

import { WORKFLOW_STAGES, type ResponsibilityParty, type WorkflowStageId } from '../../../types/darkStoreExpansion';

export function formatInr(amount: number | null | undefined, decimals = 0): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}₹${abs.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatCompactInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)} L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)} K`;
  return `${sign}₹${abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function formatNum(val: number | null | undefined, decimals = 0): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function getStageMeta(stageId: WorkflowStageId) {
  return WORKFLOW_STAGES.find((s) => s.id === stageId) || WORKFLOW_STAGES[0];
}

export function getStageTextTone(stageId: WorkflowStageId): string {
  if (stageId === 'live') return 'text-emerald-700 font-semibold';
  if (stageId === 'approved' || stageId === 'ready_to_launch' || stageId === 'store_setup_in_progress') {
    return 'text-teal-700 font-semibold';
  }
  if (stageId === 'rejected') return 'text-rose-700 font-semibold';
  if (stageId === 'management_approval' || stageId === 'financial_review' || stageId === 'negotiation') {
    return 'text-amber-700 font-semibold';
  }
  return 'text-slate-700 font-medium';
}

export function partyLabel(party: ResponsibilityParty): string {
  if (party === 'company') return 'Company';
  if (party === 'franchisee') return 'Franchisee';
  return 'Shared';
}
