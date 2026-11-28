export type RiskTier = 'low' | 'medium' | 'high';

export type WorkspaceView = 'workbench' | 'gatekeeper' | 'vault' | 'ledger' | 'policy';

export type TransactionOutcome =
  | 'completed'
  | 'warned_proceeded'
  | 'cooldown_active'
  | 'cancelled_safe'
  | 'appealed_verified'
  | 'override_policy';

export interface ConsentSettings {
  typingDynamics: boolean;
  navigationPatterns: boolean;
  sessionContext: boolean;
}

export interface BehavioralBaseline {
  profileId: string;
  calibratedAt: string;
  source: 'precalibrated' | 'user_calibrated';
  avgFlightTimeMs: number;
  flightTimeVarianceMs: number;
  avgHoldTimeMs: number;
  normalBackspaceRatio: number;
  normalFieldSwitchRate: number;
  typicalTransferLimitInr: number;
  sampleCount: number;
}

export interface SanitizedTelemetry {
  avgFlightTimeMs: number;
  flightTimeVarianceMs: number;
  avgHoldTimeMs: number;
  backspaceRatio: number;
  keystrokeCount: number;
  pointerJitterIndex: number;
  hesitationLoops: number;
  fieldSwitchCount: number;
  sessionDurationSec: number;
  tabSwitchCount: number;
  activeUnknownCall: boolean;
  newPayeeFlag: boolean;
  amountInr: number;
  consent: ConsentSettings;
}

export interface SignalBreakdown {
  typingDeviation: number;
  backspaceSurge: number;
  navigationJitter: number;
  sessionPressure: number;
}

export interface PolicyConfig {
  mediumThreshold: number;
  highThreshold: number;
  cooldownMinutes: number;
  weights: {
    typing: number;
    navigation: number;
    session: number;
  };
}

export interface RiskAssessment {
  crs: number;
  tier: RiskTier;
  confidence: number;
  recommendedAction: 'monitor' | 'warn' | 'cooldown';
  signals: SignalBreakdown;
  explanations: string[];
  evaluatedAt: string;
  signature: string;
  auditEntry?: AuditLogEntry;
}

export interface AuditLogEntry {
  id: string;
  index: number;
  timestamp: string;
  maskedPayee: string;
  channel: 'UPI' | 'IMPS' | 'NEFT';
  amountInr: number;
  crs: number;
  tier: RiskTier;
  confidence: number;
  scenarioLabel: string;
  outcome: TransactionOutcome;
  signals: SignalBreakdown;
  prevHash: string;
  entryHash: string;
  hmacSignature: string;
  tampered?: boolean;
}

export interface LedgerKpis {
  totalAssessed: number;
  highRiskInterceptions: number;
  protectedValueInr: number;
  falsePositiveRatePct: number;
  avgCrs: number;
}

export interface ChainVerificationResult {
  valid: boolean;
  checkedEntries: number;
  brokenAtIndex: number | null;
  brokenEntryId: string | null;
  reason: string;
  expectedHash?: string;
  actualHash?: string;
  verifiedAt: string;
}

export interface VaultRecord {
  algorithm: 'AES-GCM';
  keyLengthBits: 256;
  ivBase64: string;
  ciphertextBase64: string;
  keyFingerprint: string;
  updatedAt: string;
  rotationCount: number;
  byteLength: number;
}

export interface TelemetryPoint {
  time: string;
  crs: number;
  typing: number;
  navigation: number;
  session: number;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  shortLabel: string;
  summary: string;
  expectedTier: RiskTier;
  payeeName: string;
  upiId: string;
  amountInr: string;
  remark: string;
  channel: 'UPI' | 'IMPS' | 'NEFT';
  activeUnknownCall: boolean;
  newPayeeFlag: boolean;
  telemetryOverlay: {
    avgFlightTimeMs: number;
    flightTimeVarianceMs: number;
    avgHoldTimeMs: number;
    backspaceRatio: number;
    pointerJitterIndex: number;
    hesitationLoops: number;
    fieldSwitchCount: number;
    tabSwitchCount: number;
  } | null;
}
