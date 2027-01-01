import { ACCOUNT_ID_PATTERN, normalizeAccountId } from '../../lib/accountId';
import type { DatasetId } from '../../types/dynamic';
import { InvestigationRequest } from '../../types/investigation';

export interface FormValues {
  accountId: string;
  reportedTransactionId?: string;
  startDate: string;
  endDate: string;
  maxDepth: number;
  maxNodes: number;
  windowHours: number;
  scope: 'flagged' | 'all';
  maxAccounts: number;
}

export const DEFAULT_FORM: FormValues = {
  accountId: '',
  reportedTransactionId: '',
  startDate: '',
  endDate: '',
  maxDepth: 3,
  maxNodes: 200,
  windowHours: 72,
  scope: 'flagged',
  maxAccounts: 25,
};

/** Validates the form; returns an error message or the API request. Limits match the API's own. */
export function toRequest(v: FormValues, datasetId: DatasetId = 'demo-ledger'): { error: string } | { request: InvestigationRequest } {
  const accountId = datasetId === 'forensic-scenarios' ? v.accountId.trim().toUpperCase() : normalizeAccountId(v.accountId);
  if (!accountId) return { error: 'Enter the account ID to investigate.' };
  if (!ACCOUNT_ID_PATTERN.test(accountId)) {
    return { error: 'Account IDs use letters, numbers, dots, dashes and underscores only (for example ACC-000001).' };
  }
  if (v.startDate && v.endDate && v.endDate < v.startDate) return { error: 'The end date must be on or after the start date.' };
  const reported = v.reportedTransactionId?.trim();
  if (reported && !/^[A-Za-z0-9_.-]{1,128}$/.test(reported)) return { error: 'Enter a valid reported transaction ID.' };
  const bounded = (n: number, lo: number, hi: number, name: string) =>
    Number.isFinite(n) && n >= lo && n <= hi ? null : `${name} must be between ${lo} and ${hi}.`;
  const problem =
    bounded(v.maxDepth, 1, 6, 'Trace depth') ??
    bounded(v.maxNodes, 2, 200, 'Account limit') ??
    bounded(v.windowHours, 1, 720, 'Follow-on window') ??
    bounded(v.maxAccounts, 1, 60, 'Accounts assessed');
  if (problem) return { error: problem };
  return {
    request: {
      account_id: accountId,
      ...(reported ? { reported_transaction_id: reported } : {}),
      start_date: v.startDate || null,
      end_date: v.endDate || null,
      max_depth: v.maxDepth,
      max_nodes: v.maxNodes,
      onward_window_hours: v.windowHours,
      trace_scope: v.scope,
      max_accounts_analyzed: v.maxAccounts,
    },
  };
}
