import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  AuditLogEntry,
  PolicyConfig,
  RiskAssessment,
  ScenarioPreset,
  TransactionOutcome,
} from '../types/aegis';
import { SCENARIO_PRESETS, formatInr } from '../lib/scenarios';

interface PaymentSimulatorProps {
  activeScenario: ScenarioPreset;
  onSelectScenario: (preset: ScenarioPreset) => void;
  payeeName: string;
  upiId: string;
  amountInr: string;
  remark: string;
  channel: 'UPI' | 'IMPS' | 'NEFT';
  activeUnknownCall: boolean;
  newPayeeFlag: boolean;
  onChangePayeeName: (v: string) => void;
  onChangeUpiId: (v: string) => void;
  onChangeAmountInr: (v: string) => void;
  onChangeRemark: (v: string) => void;
  onChangeChannel: (v: 'UPI' | 'IMPS' | 'NEFT') => void;
  onToggleUnknownCall: () => void;
  onToggleNewPayee: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onKeyUp: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
  onFieldFocus: (fieldId: string) => void;
  liveAssessment: RiskAssessment | null;
  policy: PolicyConfig;
  isSubmitting: boolean;
  committedEntry: AuditLogEntry | null;
  onSubmitPayment: () => Promise<void>;
  onResolveIntervention: (entryId: string, outcome: TransactionOutcome) => Promise<void>;
  onClearIntervention: () => void;
}

const TRUSTED_CONTACT_DEMO_CODE = '482910';

export function PaymentSimulator({
  activeScenario,
  onSelectScenario,
  payeeName,
  upiId,
  amountInr,
  remark,
  channel,
  activeUnknownCall,
  newPayeeFlag,
  onChangePayeeName,
  onChangeUpiId,
  onChangeAmountInr,
  onChangeRemark,
  onChangeChannel,
  onToggleUnknownCall,
  onToggleNewPayee,
  onKeyDown,
  onKeyUp,
  onPointerMove,
  onFieldFocus,
  liveAssessment,
  policy,
  isSubmitting,
  committedEntry,
  onSubmitPayment,
  onResolveIntervention,
  onClearIntervention,
}: PaymentSimulatorProps) {
  const [pinInput, setPinInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(policy.cooldownMinutes * 60);
  const [fastForwardDemo, setFastForwardDemo] = useState(false);
  const [warnSeconds, setWarnSeconds] = useState(10);
  const [showAppealBox, setShowAppealBox] = useState(false);
  const [appealCode, setAppealCode] = useState('');
  const [appealError, setAppealError] = useState<string | null>(null);
  const [resolvedBanner, setResolvedBanner] = useState<{
    title: string;
    detail: string;
    tone: 'safe' | 'verified';
  } | null>(null);

  // Reset timers whenever a new intervention is triggered
  useEffect(() => {
    if (!committedEntry) {
      setShowAppealBox(false);
      setAppealCode('');
      setAppealError(null);
      setFastForwardDemo(false);
      return;
    }
    if (committedEntry.tier === 'high') {
      setCooldownSeconds(policy.cooldownMinutes * 60);
      setResolvedBanner(null);
    } else if (committedEntry.tier === 'medium') {
      setWarnSeconds(10);
      setResolvedBanner(null);
    } else {
      setResolvedBanner(null);
    }
  }, [committedEntry, policy.cooldownMinutes]);

  // High-risk cool-down countdown timer
  useEffect(() => {
    if (!committedEntry || committedEntry.tier !== 'high' || resolvedBanner) return;
    if (cooldownSeconds <= 0) return;
    const interval = window.setInterval(
      () => {
        setCooldownSeconds((prev) => Math.max(0, prev - (fastForwardDemo ? 15 : 1)));
      },
      fastForwardDemo ? 250 : 1000
    );
    return () => window.clearInterval(interval);
  }, [committedEntry, cooldownSeconds, fastForwardDemo, resolvedBanner]);

  // Medium-risk 10-second reflection timer
  useEffect(() => {
    if (!committedEntry || committedEntry.tier !== 'medium' || resolvedBanner) return;
    if (warnSeconds <= 0) return;
    const interval = window.setInterval(() => {
      setWarnSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [committedEntry, warnSeconds, resolvedBanner]);

  const numericAmount = Number(amountInr.replace(/[^0-9.]/g, '')) || 0;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!payeeName.trim() || !upiId.trim()) {
      setFormError('Enter both recipient name and UPI ID or account handle.');
      return;
    }
    if (numericAmount <= 0) {
      setFormError('Enter a valid transfer amount greater than ₹0.');
      return;
    }
    if (pinInput.trim().length < 4) {
      setFormError('Enter any 4 or 6 digit demo UPI PIN (never stored or transmitted).');
      return;
    }
    await onSubmitPayment();
  };

  const handleCancelSafe = async () => {
    if (!committedEntry) return;
    await onResolveIntervention(committedEntry.id, 'cancelled_safe');
    setResolvedBanner({
      title: 'Transfer Cancelled — Funds Protected',
      detail: `${formatInr(committedEntry.amountInr)} remained safely in your account. Recorded as prevented coercion loss in the signed audit ledger.`,
      tone: 'safe',
    });
  };

  const handleProceedMedium = async () => {
    if (!committedEntry) return;
    await onResolveIntervention(committedEntry.id, 'warned_proceeded');
    setResolvedBanner({
      title: 'Transfer Confirmed After Calm Review',
      detail: `${formatInr(committedEntry.amountInr)} released following conscious reflection. Decision logged to the hash chain.`,
      tone: 'verified',
    });
  };

  const handleVerifyAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!committedEntry) return;
    if (appealCode.trim() !== TRUSTED_CONTACT_DEMO_CODE) {
      setAppealError(`Invalid verification code. For judge testing, enter ${TRUSTED_CONTACT_DEMO_CODE}.`);
      return;
    }
    setAppealError(null);
    await onResolveIntervention(committedEntry.id, 'appealed_verified');
    setResolvedBanner({
      title: 'Safe Appeal Verified — User Agency Preserved',
      detail: `Trusted contact confirmation accepted. ${formatInr(committedEntry.amountInr)} released and logged as a verified appeal.`,
      tone: 'verified',
    });
  };

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <section
      onPointerMove={onPointerMove}
      aria-label="Bank and UPI Payment Simulator"
      className="bg-[#1D1D29] border border-[#2A2A3D] rounded-xl flex flex-col"
    >
      {/* Top Header & Scenario Injector Bar */}
      <div className="p-6 border-b border-[#2A2A3D] space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F4F4F8]">
              Payment Initiation Simulator
            </h2>
            <p className="text-xs text-[#9A9AB0] mt-1">
              Type normally or inject a real-world coercion scenario to observe live behavioral scoring.
            </p>
          </div>
          <div className="text-right text-xs text-[#8E8EA6] shrink-0">
            <span className="font-mono tabular-nums text-[#F4F4F8]">{channel}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>Consent Active</span>
          </div>
        </div>

        {/* Interactive Scenario Preset Controls */}
        <div
          role="group"
          aria-label="Coercion Demo Scenarios"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#14141D] border border-[#2A2A3D] rounded-lg"
        >
          {SCENARIO_PRESETS.map((preset) => {
            const isSelected = activeScenario.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onSelectScenario(preset);
                  setResolvedBanner(null);
                  onClearIntervention();
                }}
                className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap truncate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E] ${
                  isSelected
                    ? 'bg-[#2A2A3E] text-[#F4F4F8]'
                    : 'text-[#8E8EA6] hover:text-[#E2E2EC]'
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#A6A6BC] leading-relaxed">
          <span className="font-medium text-[#E06D9E]">{activeScenario.name}:</span>{' '}
          {activeScenario.summary}
        </p>
      </div>

      {/* Main Body: Either Active Intervention View or Payment Form */}
      <div className="p-6 flex-1 flex flex-col justify-between">
        {committedEntry && !resolvedBanner ? (
          <div className="space-y-6">
            {/* LOW RISK — CLEAN CONFIRMATION */}
            {committedEntry.tier === 'low' && (
              <div className="space-y-5">
                <div className="flex items-start gap-3.5">
                  <CheckCircle2 className="w-6 h-6 text-[#16A34A] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F4F4F8]">
                      Transfer Authorized Smoothly
                    </h3>
                    <p className="text-sm text-[#A6A6BC] mt-1">
                      Behavioral rhythm and session context matched your personal baseline with no coercion signals detected.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#2A2A3D] text-sm">
                  <div>
                    <div className="text-xs text-[#8E8EA6]">Amount Released</div>
                    <div className="font-mono tabular-nums text-lg font-semibold text-[#F4F4F8] mt-0.5">
                      {formatInr(committedEntry.amountInr)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#8E8EA6]">Coercion Risk Score</div>
                    <div className="font-mono tabular-nums text-lg font-semibold text-[#16A34A] mt-0.5">
                      {committedEntry.crs} / 100 · Low
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#8E8EA6]">Audit Reference</div>
                    <div className="font-mono tabular-nums text-xs text-[#D1D1E0] mt-1">
                      {committedEntry.id}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#8E8EA6]">Signed Entry Hash</div>
                    <div className="font-mono tabular-nums text-xs text-[#D1D1E0] mt-1 truncate">
                      {committedEntry.entryHash.slice(0, 20)}...
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPinInput('');
                    onClearIntervention();
                  }}
                  className="w-full py-2.5 px-4 text-sm font-medium text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] transition-colors"
                >
                  Start Another Transfer
                </button>
              </div>
            )}

            {/* MEDIUM RISK — SOFT WARNING & 10-SECOND REFLECTION */}
            {committedEntry.tier === 'medium' && (
              <div className="space-y-5">
                <div className="flex items-start gap-3.5">
                  <AlertTriangle className="w-6 h-6 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F4F4F8]">
                      Pause & Verify — Moderate Stress Signals
                    </h3>
                    <p className="text-sm text-[#A6A6BC] mt-1">
                      AegisMind noticed unusual rushing or hesitation before moving{' '}
                      <span className="font-mono tabular-nums text-[#F4F4F8]">
                        {formatInr(committedEntry.amountInr)}
                      </span>
                      . Take a breath and confirm this transfer is genuinely your choice.
                    </p>
                  </div>
                </div>

                <div className="py-4 border-y border-[#2A2A3D] space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#9A9AB0]">
                    <span>Coercion Risk Score</span>
                    <span className="font-mono tabular-nums font-semibold text-[#D97706]">
                      {committedEntry.crs} / 100 · Medium Risk
                    </span>
                  </div>
                  {liveAssessment?.explanations.map((line, i) => (
                    <p key={i} className="text-xs text-[#C7C7D8] leading-relaxed">
                      • {line}
                    </p>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={handleCancelSafe}
                    className="flex-1 py-2.5 px-4 text-sm font-medium text-[#F4F4F8] bg-[#252536] border border-[#383852] rounded-lg hover:bg-[#2F2F44] transition-colors whitespace-nowrap"
                  >
                    Cancel Transfer
                  </button>
                  <button
                    type="button"
                    disabled={warnSeconds > 0}
                    onClick={handleProceedMedium}
                    className="flex-1 py-2.5 px-4 text-sm font-medium text-[#14141D] bg-[#D97706] rounded-lg hover:bg-[#E58A1E] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    {warnSeconds > 0
                      ? `Continue in ${warnSeconds}s`
                      : 'Confirm & Release Funds'}
                  </button>
                </div>
              </div>
            )}

            {/* HIGH RISK — 15-MINUTE COOL-DOWN SHIELD & TRANSPARENT APPEAL */}
            {committedEntry.tier === 'high' && (
              <div className="space-y-5">
                <div className="flex items-start gap-3.5">
                  <ShieldAlert className="w-6 h-6 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#F4F4F8]">
                      Cool-Down Shield Activated
                    </h3>
                    <p className="text-sm text-[#B3B3C8] mt-1 leading-relaxed">
                      Strong behavioral duress signals were detected for{' '}
                      <span className="font-mono tabular-nums text-[#F4F4F8]">
                        {formatInr(committedEntry.amountInr)}
                      </span>
                      . No government agency, police officer, or bank demands immediate UPI/IMPS transfers on a live call.
                    </p>
                  </div>
                </div>

                {/* Live Countdown Display */}
                <div className="p-4 bg-[#14141D] border border-[#2E2E42] rounded-lg flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-[#E06D9E]" aria-hidden="true" />
                    <div>
                      <div className="text-xs text-[#8E8EA6]">Protective Cool-Down Timer</div>
                      <div className="font-mono tabular-nums text-2xl font-semibold text-[#F4F4F8]">
                        {formatTimer(cooldownSeconds)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFastForwardDemo((v) => !v)}
                    className="px-3 py-1.5 text-xs font-medium text-[#D1D1E0] bg-[#1D1D29] border border-[#34344B] rounded-md hover:bg-[#262638] transition-colors whitespace-nowrap"
                  >
                    {fastForwardDemo ? 'Normal Speed' : 'Demo Fast-Forward'}
                  </button>
                </div>

                {/* Triggered Signals Summary */}
                <div className="space-y-1.5 text-xs text-[#C7C7D8]">
                  <div className="text-[#8E8EA6] font-medium">
                    Detected Risk Factors (CRS {committedEntry.crs}/100 · Signal, not a verdict):
                  </div>
                  {liveAssessment?.explanations.map((line, idx) => (
                    <p key={idx} className="leading-relaxed">
                      • {line}
                    </p>
                  ))}
                </div>

                {/* Primary Safe Actions */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={handleCancelSafe}
                    className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors whitespace-nowrap"
                  >
                    Cancel & Protect Funds
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAppealBox((v) => !v)}
                    className="flex-1 py-2.5 px-4 text-sm font-medium text-[#F4F4F8] bg-[#252536] border border-[#383852] rounded-lg hover:bg-[#2F2F44] transition-colors whitespace-nowrap"
                  >
                    {showAppealBox ? 'Hide Safe Appeal' : 'Safe Appeal / Verify'}
                  </button>
                </div>

                {/* Transparent Appeal Path (Preserves User Agency) */}
                {showAppealBox && (
                  <form
                    onSubmit={handleVerifyAppeal}
                    className="pt-4 border-t border-[#2A2A3D] space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#F4F4F8]">
                        Trusted Contact Verification Code
                      </span>
                      <span className="font-mono tabular-nums text-[#E06D9E]">
                        Demo code: {TRUSTED_CONTACT_DEMO_CODE}
                      </span>
                    </div>
                    <p className="text-xs text-[#9A9AB0]">
                      To override the cool-down immediately, confirm with your pre-registered trusted contact and enter the 6-digit verification code.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={appealCode}
                        onChange={(e) => setAppealCode(e.target.value)}
                        placeholder="Enter 6-digit code"
                        className="flex-1 px-3 py-2 text-sm font-mono tabular-nums bg-[#14141D] border border-[#34344B] rounded-lg text-[#F4F4F8] placeholder:text-[#666680] focus:outline-none focus:border-[#E06D9E]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-medium text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] transition-colors whitespace-nowrap"
                      >
                        Verify & Release
                      </button>
                    </div>
                    {appealError && (
                      <p className="text-xs text-[#F87171]">{appealError}</p>
                    )}
                  </form>
                )}
              </div>
            )}
          </div>
        ) : resolvedBanner ? (
          <div className="space-y-6 py-4">
            <div className="flex items-start gap-3.5">
              <ShieldCheck
                className={`w-6 h-6 shrink-0 mt-0.5 ${
                  resolvedBanner.tone === 'safe' ? 'text-[#16A34A]' : 'text-[#E06D9E]'
                }`}
                aria-hidden="true"
              />
              <div>
                <h3 className="font-display text-lg font-semibold text-[#F4F4F8]">
                  {resolvedBanner.title}
                </h3>
                <p className="text-sm text-[#A6A6BC] mt-1 leading-relaxed">
                  {resolvedBanner.detail}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setResolvedBanner(null);
                setPinInput('');
                onClearIntervention();
              }}
              className="w-full py-2.5 px-4 text-sm font-medium text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] transition-colors"
            >
              Return to Payment Simulator
            </button>
          </div>
        ) : (
          /* ACTIVE PAYMENT SIMULATOR FORM */
          <form onSubmit={handleFormSubmit} className="space-y-4">
            {/* Channel Selector */}
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-[#A1A1B5]">Payment Rail</span>
              <div className="flex items-center gap-1 p-0.5 bg-[#14141D] border border-[#2A2A3D] rounded-lg">
                {(['UPI', 'IMPS', 'NEFT'] as const).map((rail) => (
                  <button
                    key={rail}
                    type="button"
                    onClick={() => onChangeChannel(rail)}
                    className={`px-3 py-1 text-xs font-mono rounded-md transition-colors ${
                      channel === rail
                        ? 'bg-[#2A2A3E] text-[#F4F4F8]'
                        : 'text-[#8E8EA6] hover:text-[#D1D1E0]'
                    }`}
                  >
                    {rail}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="sim-payee"
                  className="block text-xs font-medium text-[#A1A1B5] mb-1.5"
                >
                  Recipient Name
                </label>
                <input
                  id="sim-payee"
                  type="text"
                  value={payeeName}
                  onChange={(e) => onChangePayeeName(e.target.value)}
                  onFocus={() => onFieldFocus('payee')}
                  onKeyDown={onKeyDown}
                  onKeyUp={onKeyUp}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#14141D] border border-[#2E2E42] rounded-lg text-[#F4F4F8] placeholder:text-[#62627A] focus:outline-none focus:border-[#E06D9E] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="sim-upi"
                  className="block text-xs font-medium text-[#A1A1B5] mb-1.5"
                >
                  UPI ID / Account Handle
                </label>
                <input
                  id="sim-upi"
                  type="text"
                  value={upiId}
                  onChange={(e) => onChangeUpiId(e.target.value)}
                  onFocus={() => onFieldFocus('upi')}
                  onKeyDown={onKeyDown}
                  onKeyUp={onKeyUp}
                  placeholder="name@bank"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#14141D] border border-[#2E2E42] rounded-lg text-[#F4F4F8] placeholder:text-[#62627A] focus:outline-none focus:border-[#E06D9E] transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="sim-amount"
                  className="block text-xs font-medium text-[#A1A1B5] mb-1.5"
                >
                  Transfer Amount (INR)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-[#8E8EA6]">
                    ₹
                  </span>
                  <input
                    id="sim-amount"
                    type="text"
                    inputMode="numeric"
                    value={amountInr}
                    onChange={(e) => onChangeAmountInr(e.target.value.replace(/[^0-9]/g, ''))}
                    onFocus={() => onFieldFocus('amount')}
                    onKeyDown={onKeyDown}
                    onKeyUp={onKeyUp}
                    placeholder="5000"
                    className="w-full pl-8 pr-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#14141D] border border-[#2E2E42] rounded-lg text-[#F4F4F8] placeholder:text-[#62627A] focus:outline-none focus:border-[#E06D9E] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="sim-pin"
                  className="block text-xs font-medium text-[#A1A1B5] mb-1.5"
                >
                  Demo UPI PIN (Timing Only)
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-3.5 h-3.5 text-[#787891] absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="sim-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/[^0-9]/g, ''))}
                    onFocus={() => onFieldFocus('pin')}
                    onKeyDown={onKeyDown}
                    onKeyUp={onKeyUp}
                    placeholder="••••••"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono tracking-widest bg-[#14141D] border border-[#2E2E42] rounded-lg text-[#F4F4F8] placeholder:text-[#62627A] focus:outline-none focus:border-[#E06D9E] transition-colors"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="sim-remark"
                className="block text-xs font-medium text-[#A1A1B5] mb-1.5"
              >
                Transfer Note (Type erratically & hit Backspace to test live stress detection)
              </label>
              <input
                id="sim-remark"
                type="text"
                value={remark}
                onChange={(e) => onChangeRemark(e.target.value)}
                onFocus={() => onFieldFocus('remark')}
                onKeyDown={onKeyDown}
                onKeyUp={onKeyUp}
                placeholder="Write a payment note..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#14141D] border border-[#2E2E42] rounded-lg text-[#F4F4F8] placeholder:text-[#62627A] focus:outline-none focus:border-[#E06D9E] transition-colors"
              />
            </div>

            {/* Permissioned Session Context Toggles */}
            <div className="pt-3 border-t border-[#2A2A3D] grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onToggleUnknownCall}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-xs transition-colors ${
                  activeUnknownCall
                    ? 'bg-[#DC2626]/10 border-[#DC2626]/50 text-[#FCA5A5]'
                    : 'bg-[#14141D] border-[#2E2E42] text-[#A1A1B5] hover:text-[#F4F4F8]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Active Unknown Call</span>
                </span>
                <span className="font-mono font-medium">
                  {activeUnknownCall ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleNewPayee}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-xs transition-colors ${
                  newPayeeFlag
                    ? 'bg-[#D97706]/10 border-[#D97706]/50 text-[#FCD34D]'
                    : 'bg-[#14141D] border-[#2E2E42] text-[#A1A1B5] hover:text-[#F4F4F8]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>First-Time Payee</span>
                </span>
                <span className="font-mono font-medium">
                  {newPayeeFlag ? 'YES' : 'NO'}
                </span>
              </button>
            </div>

            {formError && (
              <p className="text-xs text-[#F87171]" role="alert">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-5 text-sm font-semibold text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] disabled:opacity-60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E]"
            >
              {isSubmitting
                ? 'Evaluating Behavioral Risk...'
                : `Authorize ${numericAmount > 0 ? formatInr(numericAmount) : 'Transfer'}`}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
