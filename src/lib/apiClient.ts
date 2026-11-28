import type {
  AuditLogEntry,
  BehavioralBaseline,
  ChainVerificationResult,
  LedgerKpis,
  PolicyConfig,
  RiskAssessment,
  SanitizedTelemetry,
  TransactionOutcome,
} from '../types/aegis';

export interface BootstrapResponse {
  policy: PolicyConfig;
  auditLog: AuditLogEntry[];
  kpis: LedgerKpis;
  chainStatus: ChainVerificationResult;
  securityMeta: {
    hmacKeyFingerprint: string;
    schemaValidation: string;
    rateLimitPerMin: number;
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const apiClient = {
  bootstrap: () => requestJson<BootstrapResponse>('/api/bootstrap'),

  assessRisk: (payload: {
    telemetry: SanitizedTelemetry;
    baseline: BehavioralBaseline;
    commitTransaction?: boolean;
    maskedPayee?: string;
    channel?: 'UPI' | 'IMPS' | 'NEFT';
    scenarioLabel?: string;
  }) =>
    requestJson<RiskAssessment & { kpis: LedgerKpis }>('/api/risk/assess', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resolveAuditEntry: (entryId: string, outcome: TransactionOutcome) =>
    requestJson<{
      resolutionEntry: AuditLogEntry;
      auditLog: AuditLogEntry[];
      kpis: LedgerKpis;
      chainStatus: ChainVerificationResult;
    }>(`/api/audit/${encodeURIComponent(entryId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ outcome }),
    }),

  verifyChain: () =>
    requestJson<ChainVerificationResult>('/api/audit/verify', {
      method: 'POST',
    }),

  simulateTamper: (entryId?: string) =>
    requestJson<{
      tamperedEntryId: string;
      auditLog: AuditLogEntry[];
      chainStatus: ChainVerificationResult;
    }>('/api/audit/simulate-tamper', {
      method: 'POST',
      body: JSON.stringify(entryId ? { entryId } : {}),
    }),

  restoreChain: () =>
    requestJson<{
      auditLog: AuditLogEntry[];
      kpis: LedgerKpis;
      chainStatus: ChainVerificationResult;
    }>('/api/audit/restore', {
      method: 'POST',
    }),

  clearAudit: () =>
    requestJson<{
      auditLog: AuditLogEntry[];
      kpis: LedgerKpis;
      chainStatus: ChainVerificationResult;
    }>('/api/audit', {
      method: 'DELETE',
    }),

  reseedAudit: () =>
    requestJson<{
      auditLog: AuditLogEntry[];
      kpis: LedgerKpis;
      chainStatus: ChainVerificationResult;
    }>('/api/audit/reseed', {
      method: 'POST',
    }),

  updatePolicy: (policy: PolicyConfig) =>
    requestJson<{ policy: PolicyConfig }>('/api/policy', {
      method: 'PUT',
      body: JSON.stringify(policy),
    }),
};
