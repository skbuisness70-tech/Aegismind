import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import type {
  AuditLogEntry,
  BehavioralBaseline,
  ChainVerificationResult,
  ConsentSettings,
  LedgerKpis,
  PolicyConfig,
  RiskAssessment,
  ScenarioPreset,
  TelemetryPoint,
  TransactionOutcome,
  VaultRecord,
  WorkspaceView,
} from './types/aegis';
import {
  DEFAULT_BASELINE,
  encryptAndStoreBaseline,
  loadEncryptedBaseline,
  rotateVaultKey,
  shredEncryptedVault,
} from './lib/cryptoVault';
import { SCENARIO_PRESETS, formatInr, maskPayee } from './lib/scenarios';
import { apiClient } from './lib/apiClient';
import { useBehavioralTelemetry } from './hooks/useBehavioralTelemetry';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { PaymentSimulator } from './components/PaymentSimulator';
import { LiveAnalyticsPanel } from './components/LiveAnalyticsPanel';
import { PrivacyVaultView } from './components/PrivacyVaultView';
import { AuditLedgerView } from './components/AuditLedgerView';
import { PolicyTuningView } from './components/PolicyTuningView';
import { GatekeeperView } from './components/GatekeeperView';
import { BaselineCalibrationModal } from './components/BaselineCalibrationModal';
import { CrsSparkline, CrsTrendIndicator } from './components/CrsSparkline';

const INITIAL_POLICY: PolicyConfig = {
  mediumThreshold: 35,
  highThreshold: 70,
  cooldownMinutes: 15,
  weights: {
    typing: 40,
    navigation: 30,
    session: 30,
  },
};

const INITIAL_KPIS: LedgerKpis = {
  totalAssessed: 0,
  highRiskInterceptions: 0,
  protectedValueInr: 0,
  falsePositiveRatePct: 0,
  avgCrs: 0,
};

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('workbench');
  const [calibrationOpen, setCalibrationOpen] = useState(false);

  // Encrypted Personal Baseline & Vault State
  const [baseline, setBaseline] = useState<BehavioralBaseline>(DEFAULT_BASELINE);
  const [vault, setVault] = useState<VaultRecord | null>(null);
  const [consent, setConsent] = useState<ConsentSettings>({
    typingDynamics: true,
    navigationPatterns: true,
    sessionContext: true,
  });

  // Backend Hydrated State
  const [policy, setPolicy] = useState<PolicyConfig>(INITIAL_POLICY);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [kpis, setKpis] = useState<LedgerKpis>(INITIAL_KPIS);
  const [chainStatus, setChainStatus] = useState<ChainVerificationResult | null>(null);
  const [securityMeta, setSecurityMeta] = useState<{
    hmacKeyFingerprint: string;
    schemaValidation: string;
    rateLimitPerMin: number;
  } | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  // Payment Simulator State
  const [activeScenario, setActiveScenario] = useState<ScenarioPreset>(SCENARIO_PRESETS[0]);
  const [payeeName, setPayeeName] = useState(SCENARIO_PRESETS[0].payeeName);
  const [upiId, setUpiId] = useState(SCENARIO_PRESETS[0].upiId);
  const [amountInr, setAmountInr] = useState(SCENARIO_PRESETS[0].amountInr);
  const [remark, setRemark] = useState(SCENARIO_PRESETS[0].remark);
  const [channel, setChannel] = useState<'UPI' | 'IMPS' | 'NEFT'>(SCENARIO_PRESETS[0].channel);
  const [activeUnknownCall, setActiveUnknownCall] = useState(
    SCENARIO_PRESETS[0].activeUnknownCall
  );
  const [gatekeeperFlagged, setGatekeeperFlagged] = useState(false);
  const [newPayeeFlag, setNewPayeeFlag] = useState(SCENARIO_PRESETS[0].newPayeeFlag);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [committedEntry, setCommittedEntry] = useState<AuditLogEntry | null>(null);

  // Live Real-Time CRS Stream State
  const [liveAssessment, setLiveAssessment] = useState<RiskAssessment | null>(null);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryPoint[]>([]);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resettingStats, setResettingStats] = useState(false);

  // Auto-cancel inline reset confirmation after 4 seconds
  useEffect(() => {
    if (!confirmingReset) return;
    const timeout = window.setTimeout(() => setConfirmingReset(false), 4000);
    return () => window.clearTimeout(timeout);
  }, [confirmingReset]);

  const numericAmount = Number(amountInr.replace(/[^0-9.]/g, '')) || 0;

  const {
    onKeyDown,
    onKeyUp,
    onPointerMove,
    onFieldFocus,
    resetSensors,
    getSanitizedSnapshot,
  } = useBehavioralTelemetry({
    consent,
    activeScenario,
    activeUnknownCall: activeUnknownCall || gatekeeperFlagged,
    newPayeeFlag,
    amountInr: numericAmount,
  });

  // Boot: Load AES-256-GCM Encrypted Baseline + Backend Risk Engine state
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [{ baseline: loadedBaseline, vault: loadedVault }, boot] = await Promise.all([
          loadEncryptedBaseline(),
          apiClient.bootstrap(),
        ]);
        if (!active) return;
        setBaseline(loadedBaseline);
        setVault(loadedVault);
        setPolicy(boot.policy);
        setAuditLog(boot.auditLog);
        setKpis(boot.kpis);
        setChainStatus(boot.chainStatus);
        setSecurityMeta(boot.securityMeta);
      } catch (err) {
        if (!active) return;
        setBootError(err instanceof Error ? err.message : 'Unable to connect to Risk Engine.');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Keep latest snapshot callback in a ref for clean 850ms streaming interval
  const snapshotRef = useRef(getSanitizedSnapshot);
  snapshotRef.current = getSanitizedSnapshot;
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;

  const evaluateNow = useCallback(async () => {
    try {
      const snapshot = snapshotRef.current();
      const result = await apiClient.assessRisk({
        telemetry: snapshot,
        baseline: baselineRef.current,
        commitTransaction: false,
      });
      setLiveAssessment(result);
      const timeLabel = new Date().toLocaleTimeString([], {
        minute: '2-digit',
        second: '2-digit',
      });
      setTelemetryHistory((prev) => {
        const next: TelemetryPoint[] = [
          ...prev,
          {
            time: timeLabel,
            crs: result.crs,
            typing: result.signals.typingDeviation,
            navigation: result.signals.navigationJitter,
            session: result.signals.sessionPressure,
          },
        ];
        return next.length > 24 ? next.slice(next.length - 24) : next;
      });
    } catch {
      // Quiet retry on next tick
    }
  }, []);

  // Real-time 850ms Risk Engine polling loop
  useEffect(() => {
    evaluateNow();
    const timer = window.setInterval(evaluateNow, 850);
    return () => window.clearInterval(timer);
  }, [evaluateNow, activeScenario.id, activeUnknownCall, gatekeeperFlagged, newPayeeFlag, consent, policy]);

  const handleSelectScenario = (preset: ScenarioPreset) => {
    setActiveScenario(preset);
    setPayeeName(preset.payeeName);
    setUpiId(preset.upiId);
    setAmountInr(preset.amountInr);
    setRemark(preset.remark);
    setChannel(preset.channel);
    setActiveUnknownCall(preset.activeUnknownCall);
    setNewPayeeFlag(preset.newPayeeFlag);
    resetSensors();
  };

  const handleResetSession = () => {
    handleSelectScenario(SCENARIO_PRESETS[0]);
    setCommittedEntry(null);
    setTelemetryHistory([]);
  };

  const handleSubmitPayment = async () => {
    setIsSubmitting(true);
    try {
      const snapshot = getSanitizedSnapshot();
      const response = await apiClient.assessRisk({
        telemetry: snapshot,
        baseline,
        commitTransaction: true,
        maskedPayee: maskPayee(payeeName, upiId),
        channel,
        scenarioLabel: activeScenario.shortLabel,
      });
      setLiveAssessment(response);
      setKpis(response.kpis);
      if (response.auditEntry) {
        setCommittedEntry(response.auditEntry);
        setAuditLog((prev) => [response.auditEntry!, ...prev]);
        const verified = await apiClient.verifyChain();
        setChainStatus(verified);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResolveIntervention = async (
    entryId: string,
    outcome: TransactionOutcome
  ) => {
    const res = await apiClient.resolveAuditEntry(entryId, outcome);
    setAuditLog(res.auditLog);
    setKpis(res.kpis);
    setChainStatus(res.chainStatus);
  };

  const handleToggleConsent = (key: keyof ConsentSettings) => {
    setConsent((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSaveBaseline = async (nextBaseline: BehavioralBaseline) => {
    const nextVault = await encryptAndStoreBaseline(nextBaseline);
    setBaseline(nextBaseline);
    setVault(nextVault);
  };

  const handleRotateKey = async () => {
    const nextVault = await rotateVaultKey(baseline, vault?.rotationCount ?? 0);
    setVault(nextVault);
  };

  const handleShredVault = async () => {
    shredEncryptedVault();
    const freshDefault: BehavioralBaseline = {
      ...DEFAULT_BASELINE,
      calibratedAt: new Date().toISOString(),
    };
    const nextVault = await encryptAndStoreBaseline(freshDefault, 0);
    setBaseline(freshDefault);
    setVault(nextVault);
  };

  const handleVerifyChain = async () => {
    const res = await apiClient.verifyChain();
    setChainStatus(res);
  };

  const handleSimulateTamper = async (entryId?: string) => {
    const res = await apiClient.simulateTamper(entryId);
    setAuditLog(res.auditLog);
    setChainStatus(res.chainStatus);
  };

  const handleRestoreChain = async () => {
    const res = await apiClient.restoreChain();
    setAuditLog(res.auditLog);
    setKpis(res.kpis);
    setChainStatus(res.chainStatus);
  };

  const handleClearLedger = async () => {
    const res = await apiClient.clearAudit();
    setAuditLog(res.auditLog);
    setKpis(res.kpis);
    setChainStatus(res.chainStatus);
  };

  const handleResetStats = async () => {
    setResettingStats(true);
    try {
      const res = await apiClient.clearAudit();
      setAuditLog(res.auditLog);
      setKpis(res.kpis);
      setChainStatus(res.chainStatus);
      setTelemetryHistory([]);
      setCommittedEntry(null);
      resetSensors();
      setConfirmingReset(false);
    } finally {
      setResettingStats(false);
    }
  };

  const handleReseedLedger = async () => {
    const res = await apiClient.reseedAudit();
    setAuditLog(res.auditLog);
    setKpis(res.kpis);
    setChainStatus(res.chainStatus);
  };

  const handleRestoreDemoFromCard = async () => {
    setResettingStats(true);
    try {
      await handleReseedLedger();
    } finally {
      setResettingStats(false);
    }
  };

  const handleSavePolicy = async (nextPolicy: PolicyConfig) => {
    const res = await apiClient.updatePolicy(nextPolicy);
    setPolicy(res.policy);
  };

  const currentSnapshot = getSanitizedSnapshot();

  const liveCrs = liveAssessment?.crs ?? 0;
  const isHighDanger = liveCrs >= policy.highThreshold;
  const crsExcess = Math.max(0, liveCrs - policy.highThreshold);
  const dangerIntensity = isHighDanger
    ? Math.min(1, crsExcess / Math.max(1, 100 - policy.highThreshold))
    : 0;

  const dangerPulseStyle = {
    '--danger-min-opacity': (0.28 + dangerIntensity * 0.24).toFixed(2),
    '--danger-max-opacity': (0.58 + dangerIntensity * 0.42).toFixed(2),
    '--danger-pulse-duration': `${(2.35 - dangerIntensity * 1.25).toFixed(2)}s`,
  } as CSSProperties;

  return (
    <div className="min-h-screen bg-[#14141D] text-[#F4F4F8] flex flex-col lg:flex-row">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        consent={consent}
        kpis={kpis}
        chainValid={chainStatus?.valid ?? true}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeView={activeView}
          baseline={baseline}
          onOpenCalibration={() => setCalibrationOpen(true)}
          onResetSession={handleResetSession}
        />

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {bootError && (
            <div
              role="alert"
              className="p-4 bg-[#26161C] border border-[#DC2626]/50 rounded-xl text-xs text-[#FCA5A5]"
            >
              Risk Engine connection issue: {bootError}
            </div>
          )}

          {activeView === 'workbench' && (
            <div className="relative rounded-2xl p-3 -m-3 space-y-6">
              {/* Compositor-only danger pulse overlay intensifying with CRS above High threshold */}
              {isHighDanger && (
                <>
                  <div
                    aria-hidden="true"
                    style={dangerPulseStyle}
                    className="pointer-events-none absolute inset-0 rounded-2xl workbench-danger-aura"
                  />
                  <div
                    aria-hidden="true"
                    style={{ opacity: 0.08 + dangerIntensity * 0.14 }}
                    className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(circle_at_50%_0%,rgba(220,38,38,0.55),transparent_72%)] transition-opacity duration-300"
                  />
                </>
              )}

              {isHighDanger && (
                <div
                  role="status"
                  aria-live="polite"
                  className="relative z-10 px-4 py-2.5 rounded-xl bg-[#26141A]/90 border border-[#DC2626]/45 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 text-[#FECACA]">
                    <ShieldAlert className="w-4 h-4 text-[#F87171] shrink-0" aria-hidden="true" />
                    <span className="font-medium">High-Risk Coercion Threshold Exceeded</span>
                    <span className="text-[#7F4A52]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[#F87171]">
                      CRS {liveCrs} / 100
                    </span>
                    <span className="text-[#A8757E]">
                      (Policy High &ge; {policy.highThreshold})
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-[#FCA5A5]">
                    {crsExcess > 0 ? `+${crsExcess} pts above threshold` : 'At threshold'} · Cool-Down Armed
                  </div>
                </div>
              )}

              {/* Primary Split-Screen Flagship Workbench */}
              <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
                <div className="xl:col-span-6 flex flex-col [&>section]:flex-1">
                  <PaymentSimulator
                    activeScenario={activeScenario}
                    onSelectScenario={handleSelectScenario}
                    payeeName={payeeName}
                    upiId={upiId}
                    amountInr={amountInr}
                    remark={remark}
                    channel={channel}
                    activeUnknownCall={activeUnknownCall}
                    newPayeeFlag={newPayeeFlag}
                    onChangePayeeName={setPayeeName}
                    onChangeUpiId={setUpiId}
                    onChangeAmountInr={setAmountInr}
                    onChangeRemark={setRemark}
                    onChangeChannel={setChannel}
                    onToggleUnknownCall={() => setActiveUnknownCall((v) => !v)}
                    onToggleNewPayee={() => setNewPayeeFlag((v) => !v)}
                    onKeyDown={onKeyDown}
                    onKeyUp={onKeyUp}
                    onPointerMove={onPointerMove}
                    onFieldFocus={onFieldFocus}
                    liveAssessment={liveAssessment}
                    policy={policy}
                    isSubmitting={isSubmitting}
                    committedEntry={committedEntry}
                    onSubmitPayment={handleSubmitPayment}
                    onResolveIntervention={handleResolveIntervention}
                    onClearIntervention={() => setCommittedEntry(null)}
                  />
                </div>

                <div className="xl:col-span-6 flex flex-col [&>section]:flex-1">
                  <LiveAnalyticsPanel
                    assessment={liveAssessment}
                    telemetry={currentSnapshot}
                    baseline={baseline}
                    policy={policy}
                    history={telemetryHistory}
                  />
                </div>
              </div>

              {/* Full-Width 4-Column Operational KPI Strip Below Hero Split */}
              <section
                aria-label="Live Operational Impact Summary"
                className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-4"
              >
                <div className="p-4 bg-[#1D1D29] border border-[#2A2A3D] rounded-xl flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-[#8E8EA6]">Sessions Assessed</div>
                      {resettingStats ? (
                        <span className="text-[11px] text-[#7E7E98] whitespace-nowrap">
                          Updating...
                        </span>
                      ) : confirmingReset ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={handleResetStats}
                            className="font-medium text-[#F87171] hover:text-[#FCA5A5] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E] rounded-sm"
                          >
                            Confirm
                          </button>
                          <span className="text-[#4B4B66]" aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => setConfirmingReset(false)}
                            className="text-[#8E8EA6] hover:text-[#F4F4F8] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E] rounded-sm"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : kpis.totalAssessed === 0 ? (
                        <button
                          type="button"
                          onClick={handleRestoreDemoFromCard}
                          className="text-[11px] text-[#8E8EA6] hover:text-[#E06D9E] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E] rounded-sm"
                        >
                          Restore Demo
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingReset(true)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#7E7E98] hover:text-[#E06D9E] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E] rounded-sm"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Reset Stats</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between gap-2 mt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono tabular-nums text-2xl font-semibold text-[#F4F4F8]">
                          {kpis.totalAssessed}
                        </span>
                        <CrsTrendIndicator entries={auditLog} />
                      </div>
                      <div className="text-right text-xs text-[#787891] font-mono tabular-nums">
                        Avg {kpis.avgCrs}/100
                      </div>
                    </div>
                  </div>

                  <CrsSparkline
                    entries={auditLog}
                    highThreshold={policy.highThreshold}
                    gradientId="workbench-crs-spark"
                  />
                </div>

                <div className="p-4 bg-[#1D1D29] border border-[#2A2A3D] rounded-xl">
                  <div className="text-xs text-[#8E8EA6]">Prevented Coercion Loss</div>
                  <div className="font-mono tabular-nums text-2xl font-semibold text-[#4ADE80] mt-1">
                    {formatInr(kpis.protectedValueInr)}
                  </div>
                  <div className="text-xs text-[#787891] mt-1">
                    {kpis.highRiskInterceptions} high-risk pauses
                  </div>
                </div>

                <div className="p-4 bg-[#1D1D29] border border-[#2A2A3D] rounded-xl">
                  <div className="text-xs text-[#8E8EA6]">Baseline Vault Encryption</div>
                  <div className="font-mono tabular-nums text-2xl font-semibold text-[#E06D9E] mt-1">
                    AES-256
                  </div>
                  <div className="text-xs text-[#787891] mt-1 truncate">
                    {vault ? vault.keyFingerprint : 'GCM on-device vault'}
                  </div>
                </div>

                <div className="p-4 bg-[#1D1D29] border border-[#2A2A3D] rounded-xl flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-[#8E8EA6]">Audit Chain Status</div>
                    <div
                      className={`font-mono tabular-nums text-2xl font-semibold mt-1 ${
                        chainStatus?.valid === false ? 'text-[#F87171]' : 'text-[#4ADE80]'
                      }`}
                    >
                      {chainStatus?.valid === false ? 'Alert' : 'Intact'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView('ledger')}
                    className="text-left text-xs text-[#E06D9E] hover:text-[#F3A6C6] mt-1 transition-colors"
                  >
                    Inspect SHA-256 ledger &rarr;
                  </button>
                </div>
              </section>
            </div>
          )}

          {activeView === 'gatekeeper' && (
            <GatekeeperView
              onFlagChange={setGatekeeperFlagged}
              onOpenWorkbench={() => setActiveView('workbench')}
            />
          )}

          {activeView === 'vault' && (
            <PrivacyVaultView
              vault={vault}
              baseline={baseline}
              consent={consent}
              securityMeta={securityMeta}
              onToggleConsent={handleToggleConsent}
              onRotateKey={handleRotateKey}
              onShredVault={handleShredVault}
              onOpenCalibration={() => setCalibrationOpen(true)}
            />
          )}

          {activeView === 'ledger' && (
            <AuditLedgerView
              entries={auditLog}
              kpis={kpis}
              highThreshold={policy.highThreshold}
              chainStatus={chainStatus}
              onVerifyChain={handleVerifyChain}
              onSimulateTamper={handleSimulateTamper}
              onRestoreChain={handleRestoreChain}
              onClearLedger={handleClearLedger}
              onReseedLedger={handleReseedLedger}
            />
          )}

          {activeView === 'policy' && (
            <PolicyTuningView
              policy={policy}
              auditEntries={auditLog}
              onSavePolicy={handleSavePolicy}
            />
          )}
        </main>
      </div>

      <BaselineCalibrationModal
        open={calibrationOpen}
        onClose={() => setCalibrationOpen(false)}
        onSaveBaseline={handleSaveBaseline}
      />
    </div>
  );
}
