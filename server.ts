import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import type {
  AuditLogEntry,
  BehavioralBaseline,
  ChainVerificationResult,
  LedgerKpis,
  PolicyConfig,
  RiskTier,
  SanitizedTelemetry,
  SignalBreakdown,
  TransactionOutcome,
} from './src/types/aegis';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Server-only HMAC signing secret (ephemeral random fallback if env var not set)
const HMAC_SECRET: Buffer = process.env.AEGIS_HMAC_SECRET
  ? Buffer.from(process.env.AEGIS_HMAC_SECRET, 'utf8')
  : crypto.randomBytes(32);

const SERVER_KEY_FINGERPRINT = `hmac-sha256:${crypto
  .createHash('sha256')
  .update(HMAC_SECRET)
  .digest('hex')
  .slice(0, 20)}`;

const GENESIS_HASH = '0'.repeat(64);

// Default partner policy
let activePolicy: PolicyConfig = {
  mediumThreshold: 35,
  highThreshold: 70,
  cooldownMinutes: 15,
  weights: {
    typing: 40,
    navigation: 30,
    session: 30,
  },
};

// In-memory tamper-evident ledger and clean backup snapshot for tamper restoration
let auditLedger: AuditLogEntry[] = [];
let cleanLedgerBackup: Map<string, { crs: number; amountInr: number; outcome: TransactionOutcome }> =
  new Map();

// --- Strict Zod Schemas (Zero Raw Text / PIN Acceptance) ---
const ConsentSchema = z
  .object({
    typingDynamics: z.boolean(),
    navigationPatterns: z.boolean(),
    sessionContext: z.boolean(),
  })
  .strict();

const BaselineSchema = z
  .object({
    profileId: z.string().min(1).max(64),
    calibratedAt: z.string().min(1).max(64),
    source: z.enum(['precalibrated', 'user_calibrated']),
    avgFlightTimeMs: z.number().min(20).max(2000),
    flightTimeVarianceMs: z.number().min(1).max(1500),
    avgHoldTimeMs: z.number().min(15).max(1000),
    normalBackspaceRatio: z.number().min(0).max(1),
    normalFieldSwitchRate: z.number().min(0).max(50),
    typicalTransferLimitInr: z.number().min(100).max(10_000_000),
    sampleCount: z.number().int().min(1).max(10_000),
  })
  .strict();

const TelemetrySchema = z
  .object({
    avgFlightTimeMs: z.number().min(0).max(5000),
    flightTimeVarianceMs: z.number().min(0).max(3000),
    avgHoldTimeMs: z.number().min(0).max(2000),
    backspaceRatio: z.number().min(0).max(1),
    keystrokeCount: z.number().int().min(0).max(100_000),
    pointerJitterIndex: z.number().min(0).max(100),
    hesitationLoops: z.number().int().min(0).max(200),
    fieldSwitchCount: z.number().int().min(0).max(500),
    sessionDurationSec: z.number().min(0).max(86_400),
    tabSwitchCount: z.number().int().min(0).max(200),
    activeUnknownCall: z.boolean(),
    newPayeeFlag: z.boolean(),
    amountInr: z.number().min(0).max(50_000_000),
    consent: ConsentSchema,
  })
  .strict();

const AssessRequestSchema = z
  .object({
    telemetry: TelemetrySchema,
    baseline: BaselineSchema,
    commitTransaction: z.boolean().optional().default(false),
    maskedPayee: z.string().min(1).max(120).optional(),
    channel: z.enum(['UPI', 'IMPS', 'NEFT']).optional().default('UPI'),
    scenarioLabel: z.string().min(1).max(80).optional().default('Live Sensors'),
  })
  .strict();

const ResolveRequestSchema = z
  .object({
    outcome: z.enum(['warned_proceeded', 'cancelled_safe', 'appealed_verified', 'override_policy']),
  })
  .strict();

const PolicyUpdateSchema = z
  .object({
    mediumThreshold: z.number().int().min(15).max(65),
    highThreshold: z.number().int().min(45).max(95),
    cooldownMinutes: z.number().int().min(1).max(60),
    weights: z
      .object({
        typing: z.number().int().min(10).max(80),
        navigation: z.number().int().min(10).max(80),
        session: z.number().int().min(10).max(80),
      })
      .strict(),
  })
  .strict()
  .refine((data) => data.highThreshold >= data.mediumThreshold + 15, {
    message: 'High threshold must be at least 15 points above medium threshold.',
  })
  .refine(
    (data) => data.weights.typing + data.weights.navigation + data.weights.session === 100,
    {
      message: 'Signal weights must sum to 100%.',
    }
  );

const TamperRequestSchema = z
  .object({
    entryId: z.string().min(1).max(64).optional(),
  })
  .strict();

// --- Cryptographic Hash-Chain & HMAC Helpers ---
function canonicalizeEntryPayload(entry: {
  id: string;
  index: number;
  timestamp: string;
  maskedPayee: string;
  channel: string;
  amountInr: number;
  crs: number;
  tier: string;
  outcome: string;
  prevHash: string;
}): string {
  return JSON.stringify({
    id: entry.id,
    index: entry.index,
    timestamp: entry.timestamp,
    maskedPayee: entry.maskedPayee,
    channel: entry.channel,
    amountInr: entry.amountInr,
    crs: entry.crs,
    tier: entry.tier,
    outcome: entry.outcome,
    prevHash: entry.prevHash,
  });
}

function computeEntryHash(payload: string): string {
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function signHmac(message: string): string {
  return crypto.createHmac('sha256', HMAC_SECRET).update(message).digest('hex');
}

function appendSignedEntry(input: {
  maskedPayee: string;
  channel: 'UPI' | 'IMPS' | 'NEFT';
  amountInr: number;
  crs: number;
  tier: RiskTier;
  confidence: number;
  scenarioLabel: string;
  outcome: TransactionOutcome;
  signals: SignalBreakdown;
  timestamp?: string;
}): AuditLogEntry {
  const index = auditLedger.length;
  const prevHash = index === 0 ? GENESIS_HASH : auditLedger[index - 1].entryHash;
  const id = `AMG-${String(1041 + index).padStart(4, '0')}`;
  const timestamp = input.timestamp ?? new Date().toISOString();

  const payload = canonicalizeEntryPayload({
    id,
    index,
    timestamp,
    maskedPayee: input.maskedPayee,
    channel: input.channel,
    amountInr: input.amountInr,
    crs: input.crs,
    tier: input.tier,
    outcome: input.outcome,
    prevHash,
  });

  const entryHash = computeEntryHash(payload);
  const hmacSignature = signHmac(`${entryHash}:${prevHash}`);

  const entry: AuditLogEntry = {
    id,
    index,
    timestamp,
    maskedPayee: input.maskedPayee,
    channel: input.channel,
    amountInr: input.amountInr,
    crs: input.crs,
    tier: input.tier,
    confidence: input.confidence,
    scenarioLabel: input.scenarioLabel,
    outcome: input.outcome,
    signals: input.signals,
    prevHash,
    entryHash,
    hmacSignature,
    tampered: false,
  };

  auditLedger.push(entry);
  cleanLedgerBackup.set(entry.id, {
    crs: entry.crs,
    amountInr: entry.amountInr,
    outcome: entry.outcome,
  });
  return entry;
}

function verifyLedgerChain(): ChainVerificationResult {
  const verifiedAt = new Date().toISOString();
  if (auditLedger.length === 0) {
    return {
      valid: true,
      checkedEntries: 0,
      brokenAtIndex: null,
      brokenEntryId: null,
      reason: 'Audit ledger is empty; genesis state intact.',
      verifiedAt,
    };
  }

  for (let i = 0; i < auditLedger.length; i++) {
    const entry = auditLedger[i];
    const expectedPrev = i === 0 ? GENESIS_HASH : auditLedger[i - 1].entryHash;
    if (entry.prevHash !== expectedPrev) {
      return {
        valid: false,
        checkedEntries: i + 1,
        brokenAtIndex: i,
        brokenEntryId: entry.id,
        reason: `Broken chain link at ${entry.id}: previous hash does not match entry #${i - 1}.`,
        expectedHash: expectedPrev,
        actualHash: entry.prevHash,
        verifiedAt,
      };
    }

    const recomputedPayload = canonicalizeEntryPayload({
      id: entry.id,
      index: entry.index,
      timestamp: entry.timestamp,
      maskedPayee: entry.maskedPayee,
      channel: entry.channel,
      amountInr: entry.amountInr,
      crs: entry.crs,
      tier: entry.tier,
      outcome: entry.outcome,
      prevHash: entry.prevHash,
    });
    const expectedEntryHash = computeEntryHash(recomputedPayload);
    if (expectedEntryHash !== entry.entryHash) {
      return {
        valid: false,
        checkedEntries: i + 1,
        brokenAtIndex: i,
        brokenEntryId: entry.id,
        reason: `Tampered record detected at ${entry.id}: SHA-256 content hash mismatch.`,
        expectedHash: expectedEntryHash,
        actualHash: entry.entryHash,
        verifiedAt,
      };
    }

    const expectedHmac = signHmac(`${entry.entryHash}:${entry.prevHash}`);
    const sigBuf = Buffer.from(entry.hmacSignature, 'hex');
    const expBuf = Buffer.from(expectedHmac, 'hex');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return {
        valid: false,
        checkedEntries: i + 1,
        brokenAtIndex: i,
        brokenEntryId: entry.id,
        reason: `Invalid server HMAC-SHA256 signature at ${entry.id}.`,
        expectedHash: expectedHmac,
        actualHash: entry.hmacSignature,
        verifiedAt,
      };
    }
  }

  return {
    valid: true,
    checkedEntries: auditLedger.length,
    brokenAtIndex: null,
    brokenEntryId: null,
    reason: `All ${auditLedger.length} hash-chained records and HMAC-SHA256 signatures verified.`,
    verifiedAt,
  };
}

// --- Multi-Signal Coercion Risk Score (CRS) Engine ---
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function evaluateCoercionRisk(
  telemetry: SanitizedTelemetry,
  baseline: BehavioralBaseline,
  policy: PolicyConfig
): {
  crs: number;
  tier: RiskTier;
  confidence: number;
  recommendedAction: 'monitor' | 'warn' | 'cooldown';
  signals: SignalBreakdown;
  explanations: string[];
} {
  const explanations: string[] = [];

  // 1. Typing & Touch Dynamics (0-100)
  let typingDeviation = 0;
  let backspaceSurge = 0;
  if (telemetry.consent.typingDynamics) {
    const flightDeltaRatio =
      telemetry.avgFlightTimeMs > 0
        ? Math.abs(telemetry.avgFlightTimeMs - baseline.avgFlightTimeMs) /
          Math.max(45, baseline.avgFlightTimeMs)
        : 0;
    const varianceRatio =
      telemetry.flightTimeVarianceMs > 0
        ? Math.max(0, telemetry.flightTimeVarianceMs - baseline.flightTimeVarianceMs) /
          Math.max(25, baseline.flightTimeVarianceMs)
        : 0;
    const holdDeltaRatio =
      telemetry.avgHoldTimeMs > 0
        ? Math.abs(telemetry.avgHoldTimeMs - baseline.avgHoldTimeMs) /
          Math.max(30, baseline.avgHoldTimeMs)
        : 0;

    typingDeviation = Math.round(
      clamp(flightDeltaRatio * 42 + varianceRatio * 24 + holdDeltaRatio * 28, 0, 100)
    );

    const excessBackspace = Math.max(
      0,
      telemetry.backspaceRatio - baseline.normalBackspaceRatio
    );
    backspaceSurge = Math.round(clamp(excessBackspace * 265, 0, 100));

    if (typingDeviation >= 55) {
      explanations.push(
        `Typing cadence deviated ${Math.round(flightDeltaRatio * 100)}% from your encrypted personal baseline.`
      );
    }
    if (backspaceSurge >= 45) {
      explanations.push(
        `Elevated error-correction rate (${Math.round(telemetry.backspaceRatio * 100)}% backspaces vs ${Math.round(
          baseline.normalBackspaceRatio * 100
        )}% normal).`
      );
    }
  }
  const typingComposite = Math.round(typingDeviation * 0.62 + backspaceSurge * 0.38);

  // 2. Navigation & Motor Patterns (0-100)
  let navigationJitter = 0;
  if (telemetry.consent.navigationPatterns) {
    const switchExcess = Math.max(0, telemetry.fieldSwitchCount - baseline.normalFieldSwitchRate);
    navigationJitter = Math.round(
      clamp(
        telemetry.pointerJitterIndex * 0.58 +
          telemetry.hesitationLoops * 7.5 +
          switchExcess * 3.8,
        0,
        100
      )
    );
    if (navigationJitter >= 50) {
      explanations.push(
        `Repeated hesitation loops (${telemetry.hesitationLoops}) and erratic cursor motion detected across payment fields.`
      );
    }
  }

  // 3. Permissioned Session Context (0-100)
  let sessionPressure = 0;
  if (telemetry.consent.sessionContext) {
    let score = 0;
    if (telemetry.activeUnknownCall) {
      score += 42;
      explanations.push(
        'Permissioned metadata indicates an active unknown call during high-value transfer initiation.'
      );
    }
    if (telemetry.tabSwitchCount >= 2) {
      score += clamp((telemetry.tabSwitchCount - 1) * 9, 0, 26);
      explanations.push(
        `Frequent app/tab switching (${telemetry.tabSwitchCount} switches) consistent with external instruction coaching.`
      );
    }
    if (telemetry.newPayeeFlag) {
      score += 14;
    }
    if (telemetry.amountInr > baseline.typicalTransferLimitInr) {
      const mult = telemetry.amountInr / Math.max(1000, baseline.typicalTransferLimitInr);
      score += clamp((mult - 1) * 14, 4, 24);
      if (mult >= 1.8) {
        explanations.push(
          `Transfer amount is ${mult.toFixed(1)}x higher than your typical ₹${baseline.typicalTransferLimitInr.toLocaleString(
            'en-IN'
          )} baseline.`
        );
      }
    }
    sessionPressure = Math.round(clamp(score, 0, 100));
  }

  // Re-normalize weights across consented channels only
  const activeTypingW = telemetry.consent.typingDynamics ? policy.weights.typing : 0;
  const activeNavW = telemetry.consent.navigationPatterns ? policy.weights.navigation : 0;
  const activeSessionW = telemetry.consent.sessionContext ? policy.weights.session : 0;
  const totalActiveWeight = activeTypingW + activeNavW + activeSessionW;

  let crs = 0;
  if (totalActiveWeight > 0) {
    const weighted =
      (typingComposite * activeTypingW +
        navigationJitter * activeNavW +
        sessionPressure * activeSessionW) /
      totalActiveWeight;

    // Multi-signal safeguard: no single metric triggers a High lock alone.
    const activeElevatedSignals = [
      typingComposite >= 55,
      navigationJitter >= 55,
      sessionPressure >= 55,
    ].filter(Boolean).length;

    const multiSignalBoost = activeElevatedSignals >= 2 ? 7 : activeElevatedSignals === 1 ? -4 : 0;
    const rawCrs = clamp(Math.round(weighted + multiSignalBoost), 0, 100);
    // Cap below highThreshold if fewer than 2 signal groups agree
    crs =
      activeElevatedSignals < 2 && rawCrs >= policy.highThreshold
        ? policy.highThreshold - 3
        : rawCrs;
  }

  // Confidence calculation based on consent coverage + sample size
  const consentCoverage = totalActiveWeight / 100;
  const interactionMaturity = clamp(
    0.55 + (telemetry.keystrokeCount / 20) * 0.25 + (telemetry.activeUnknownCall ? 0.12 : 0),
    0.45,
    0.98
  );
  const confidence = Math.round(clamp(consentCoverage * interactionMaturity * 100, 0, 99));

  let tier: RiskTier = 'low';
  let recommendedAction: 'monitor' | 'warn' | 'cooldown' = 'monitor';
  if (crs >= policy.highThreshold) {
    tier = 'high';
    recommendedAction = 'cooldown';
  } else if (crs >= policy.mediumThreshold) {
    tier = 'medium';
    recommendedAction = 'warn';
  }

  if (explanations.length === 0) {
    explanations.push(
      totalActiveWeight === 0
        ? 'All behavioral sensors are currently paused by user consent.'
        : 'Interaction rhythm, navigation flow, and session metadata align with your personal baseline.'
    );
  }

  return {
    crs,
    tier,
    confidence,
    recommendedAction,
    signals: {
      typingDeviation,
      backspaceSurge,
      navigationJitter,
      sessionPressure,
    },
    explanations,
  };
}

function computeKpis(): LedgerKpis {
  const totalAssessed = auditLedger.length;
  if (totalAssessed === 0) {
    return {
      totalAssessed: 0,
      highRiskInterceptions: 0,
      protectedValueInr: 0,
      falsePositiveRatePct: 0,
      avgCrs: 0,
    };
  }

  const highRiskInterceptions = auditLedger.filter((e) => e.tier === 'high').length;
  const protectedValueInr = auditLedger
    .filter((e) => e.outcome === 'cancelled_safe' || e.outcome === 'cooldown_active')
    .reduce((acc, e) => acc + e.amountInr, 0);

  const appealedCount = auditLedger.filter(
    (e) => e.outcome === 'appealed_verified' || e.outcome === 'override_policy'
  ).length;
  const intervenedCount = auditLedger.filter((e) => e.tier !== 'low').length;
  const falsePositiveRatePct =
    intervenedCount > 0 ? Number(((appealedCount / intervenedCount) * 100).toFixed(1)) : 0;
  const avgCrs = Math.round(
    auditLedger.reduce((acc, e) => acc + e.crs, 0) / Math.max(1, totalAssessed)
  );

  return {
    totalAssessed,
    highRiskInterceptions,
    protectedValueInr,
    falsePositiveRatePct,
    avgCrs,
  };
}

function seedInitialLedger(): void {
  auditLedger = [];
  cleanLedgerBackup.clear();
  const now = Date.now();

  const seeds: Array<{
    offsetMin: number;
    maskedPayee: string;
    channel: 'UPI' | 'IMPS' | 'NEFT';
    amountInr: number;
    crs: number;
    tier: RiskTier;
    confidence: number;
    scenarioLabel: string;
    outcome: TransactionOutcome;
    signals: SignalBreakdown;
  }> = [
    {
      offsetMin: 210,
      maskedPayee: 'Customs Clearance Desk (cus***@ybl)',
      channel: 'IMPS',
      amountInr: 64000,
      crs: 82,
      tier: 'high',
      confidence: 95,
      scenarioLabel: 'Digital Arrest',
      outcome: 'cancelled_safe',
      signals: { typingDeviation: 78, backspaceSurge: 76, navigationJitter: 81, sessionPressure: 89 },
    },
    {
      offsetMin: 185,
      maskedPayee: 'Cyber Clearance Cell (cyb***@ybl)',
      channel: 'IMPS',
      amountInr: 95000,
      crs: 89,
      tier: 'high',
      confidence: 96,
      scenarioLabel: 'Digital Arrest',
      outcome: 'cancelled_safe',
      signals: { typingDeviation: 84, backspaceSurge: 79, navigationJitter: 88, sessionPressure: 94 },
    },
    {
      offsetMin: 158,
      maskedPayee: 'FastMedia Settlement (fas***@okaxis)',
      channel: 'UPI',
      amountInr: 48000,
      crs: 84,
      tier: 'high',
      confidence: 95,
      scenarioLabel: 'Extortion Rush',
      outcome: 'cancelled_safe',
      signals: { typingDeviation: 81, backspaceSurge: 86, navigationJitter: 82, sessionPressure: 86 },
    },
    {
      offsetMin: 132,
      maskedPayee: 'Horizon Freight Urgent (hor***@icici)',
      channel: 'NEFT',
      amountInr: 36500,
      crs: 56,
      tier: 'medium',
      confidence: 90,
      scenarioLabel: 'CEO Wire Pressure',
      outcome: 'warned_proceeded',
      signals: { typingDeviation: 52, backspaceSurge: 49, navigationJitter: 58, sessionPressure: 60 },
    },
    {
      offsetMin: 108,
      maskedPayee: 'Rapid Refund Portal (rap***@ybl)',
      channel: 'UPI',
      amountInr: 52000,
      crs: 76,
      tier: 'high',
      confidence: 94,
      scenarioLabel: 'Support Scam Call',
      outcome: 'cancelled_safe',
      signals: { typingDeviation: 72, backspaceSurge: 74, navigationJitter: 75, sessionPressure: 82 },
    },
    {
      offsetMin: 82,
      maskedPayee: 'Karan Enterprises (kar***@hdfcbank)',
      channel: 'NEFT',
      amountInr: 32000,
      crs: 48,
      tier: 'medium',
      confidence: 88,
      scenarioLabel: 'CEO Wire Pressure',
      outcome: 'appealed_verified',
      signals: { typingDeviation: 46, backspaceSurge: 42, navigationJitter: 52, sessionPressure: 49 },
    },
    {
      offsetMin: 56,
      maskedPayee: 'Priya Nair (pri***@okicici)',
      channel: 'UPI',
      amountInr: 4200,
      crs: 28,
      tier: 'low',
      confidence: 93,
      scenarioLabel: 'Routine Transfer',
      outcome: 'completed',
      signals: { typingDeviation: 24, backspaceSurge: 22, navigationJitter: 29, sessionPressure: 26 },
    },
    {
      offsetMin: 34,
      maskedPayee: 'Urban Grocery Mart (urb***@okhdfcbank)',
      channel: 'UPI',
      amountInr: 1850,
      crs: 21,
      tier: 'low',
      confidence: 94,
      scenarioLabel: 'Merchant Payment',
      outcome: 'completed',
      signals: { typingDeviation: 18, backspaceSurge: 16, navigationJitter: 23, sessionPressure: 19 },
    },
    {
      offsetMin: 19,
      maskedPayee: 'Metro Electricity Board (met***@sbi)',
      channel: 'UPI',
      amountInr: 3150,
      crs: 16,
      tier: 'low',
      confidence: 92,
      scenarioLabel: 'Bill Payment',
      outcome: 'completed',
      signals: { typingDeviation: 14, backspaceSurge: 12, navigationJitter: 18, sessionPressure: 16 },
    },
    {
      offsetMin: 6,
      maskedPayee: 'Aarav Sharma (aar***@okhdfcbank)',
      channel: 'UPI',
      amountInr: 4500,
      crs: 13,
      tier: 'low',
      confidence: 95,
      scenarioLabel: 'Routine Transfer',
      outcome: 'completed',
      signals: { typingDeviation: 11, backspaceSurge: 9, navigationJitter: 15, sessionPressure: 12 },
    },
  ];

  for (const s of seeds) {
    appendSignedEntry({
      maskedPayee: s.maskedPayee,
      channel: s.channel,
      amountInr: s.amountInr,
      crs: s.crs,
      tier: s.tier,
      confidence: s.confidence,
      scenarioLabel: s.scenarioLabel,
      outcome: s.outcome,
      signals: s.signals,
      timestamp: new Date(now - s.offsetMin * 60_000).toISOString(),
    });
  }
}

// --- Simple In-Memory Rate Limiter (DoS Protection) ---
const rateBucket = new Map<string, { count: number; resetAt: number }>();

function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'local';
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > 240) {
    res.status(429).json({
      error: 'Rate limit exceeded. Slow down telemetry requests.',
    });
    return;
  }
  next();
}

async function startServer(): Promise<void> {
  seedInitialLedger();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  // Baseline security headers (avoid X-Frame-Options for AI Studio iframe preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'microphone=(), camera=(), geolocation=()');
    next();
  });

  app.use('/api', rateLimitMiddleware);

  // GET /api/bootstrap — Initial hydrated state
  app.get('/api/bootstrap', (_req, res) => {
    res.json({
      policy: activePolicy,
      auditLog: [...auditLedger].reverse(),
      kpis: computeKpis(),
      chainStatus: verifyLedgerChain(),
      securityMeta: {
        hmacKeyFingerprint: SERVER_KEY_FINGERPRINT,
        schemaValidation: 'Zod Strict Mode (Zero Raw Keystroke Fields)',
        rateLimitPerMin: 240,
      },
    });
  });

  // POST /api/risk/assess — Evaluate CRS & optionally append signed ledger entry
  app.post('/api/risk/assess', (req, res) => {
    const parsed = AssessRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload rejected by strict zero-raw-data validator.',
        details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }

    const { telemetry, baseline, commitTransaction, maskedPayee, channel, scenarioLabel } =
      parsed.data;
    const evaluation = evaluateCoercionRisk(telemetry, baseline, activePolicy);
    const evaluatedAt = new Date().toISOString();
    const signature = signHmac(
      `${evaluation.crs}:${evaluation.tier}:${evaluation.confidence}:${evaluatedAt}`
    ).slice(0, 32);

    let auditEntry: AuditLogEntry | undefined;
    if (commitTransaction) {
      const initialOutcome: TransactionOutcome =
        evaluation.tier === 'low'
          ? 'completed'
          : evaluation.tier === 'medium'
            ? 'warned_proceeded'
            : 'cooldown_active';

      auditEntry = appendSignedEntry({
        maskedPayee: maskedPayee ?? 'Masked Payee',
        channel,
        amountInr: telemetry.amountInr,
        crs: evaluation.crs,
        tier: evaluation.tier,
        confidence: evaluation.confidence,
        scenarioLabel,
        outcome: initialOutcome,
        signals: evaluation.signals,
        timestamp: evaluatedAt,
      });
    }

    res.json({
      ...evaluation,
      evaluatedAt,
      signature,
      auditEntry,
      kpis: computeKpis(),
    });
  });

  // POST /api/audit/:id/resolve — Record user resolution (cancel / appeal / override) cleanly
  app.post('/api/audit/:id/resolve', (req, res) => {
    const parsed = ResolveRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid resolution outcome.' });
      return;
    }

    const entryId = String(req.params.id || '');
    const original = auditLedger.find((e) => e.id === entryId);
    if (!original) {
      res.status(404).json({ error: 'Audit entry not found.' });
      return;
    }

    // Re-anchor cleanly by appending an immutable follow-up resolution event in the hash chain
    const resolutionEntry = appendSignedEntry({
      maskedPayee: original.maskedPayee,
      channel: original.channel,
      amountInr: original.amountInr,
      crs: original.crs,
      tier: original.tier,
      confidence: original.confidence,
      scenarioLabel: `${original.scenarioLabel} · Resolution`,
      outcome: parsed.data.outcome,
      signals: original.signals,
    });

    res.json({
      resolutionEntry,
      auditLog: [...auditLedger].reverse(),
      kpis: computeKpis(),
      chainStatus: verifyLedgerChain(),
    });
  });

  // POST /api/audit/verify — Cryptographic chain + HMAC verification
  app.post('/api/audit/verify', (_req, res) => {
    res.json(verifyLedgerChain());
  });

  // POST /api/audit/simulate-tamper — Mutates a record without re-signing to prove detection
  app.post('/api/audit/simulate-tamper', (req, res) => {
    const parsed = TamperRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid tamper target.' });
      return;
    }
    if (auditLedger.length === 0) {
      res.status(400).json({ error: 'No audit entries available to test.' });
      return;
    }

    const target =
      (parsed.data.entryId && auditLedger.find((e) => e.id === parsed.data.entryId)) ||
      auditLedger.find((e) => e.tier === 'high') ||
      auditLedger[auditLedger.length - 1];

    // Deliberately alter CRS & amount without recomputing SHA-256 or HMAC
    target.crs = 9;
    target.amountInr = 100;
    target.tampered = true;

    res.json({
      tamperedEntryId: target.id,
      auditLog: [...auditLedger].reverse(),
      chainStatus: verifyLedgerChain(),
    });
  });

  // POST /api/audit/restore — Restore clean un-tampered values
  app.post('/api/audit/restore', (_req, res) => {
    for (const entry of auditLedger) {
      const clean = cleanLedgerBackup.get(entry.id);
      if (clean) {
        entry.crs = clean.crs;
        entry.amountInr = clean.amountInr;
        entry.outcome = clean.outcome;
        entry.tampered = false;
      }
    }
    res.json({
      auditLog: [...auditLedger].reverse(),
      kpis: computeKpis(),
      chainStatus: verifyLedgerChain(),
    });
  });

  // DELETE /api/audit — Clear ledger (demonstrates empty state)
  app.delete('/api/audit', (_req, res) => {
    auditLedger = [];
    cleanLedgerBackup.clear();
    res.json({
      auditLog: [],
      kpis: computeKpis(),
      chainStatus: verifyLedgerChain(),
    });
  });

  // POST /api/audit/reseed — Restore demo ledger records
  app.post('/api/audit/reseed', (_req, res) => {
    seedInitialLedger();
    res.json({
      auditLog: [...auditLedger].reverse(),
      kpis: computeKpis(),
      chainStatus: verifyLedgerChain(),
    });
  });

  // PUT /api/policy — Update partner risk policy thresholds & weights
  app.put('/api/policy', (req, res) => {
    const parsed = PolicyUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid policy configuration.',
      });
      return;
    }
    activePolicy = parsed.data;
    res.json({ policy: activePolicy });
  });

  // Mount Vite middleware in dev or serve dist in prod
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AegisMind Risk Engine & UI running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AegisMind server:', err);
  process.exit(1);
});
