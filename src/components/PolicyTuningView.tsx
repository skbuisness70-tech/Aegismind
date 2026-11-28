import { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import type { AuditLogEntry, PolicyConfig } from '../types/aegis';

interface PolicyTuningViewProps {
  policy: PolicyConfig;
  auditEntries: AuditLogEntry[];
  onSavePolicy: (policy: PolicyConfig) => Promise<void>;
}

const DEFAULT_POLICY: PolicyConfig = {
  mediumThreshold: 35,
  highThreshold: 70,
  cooldownMinutes: 15,
  weights: {
    typing: 40,
    navigation: 30,
    session: 30,
  },
};

export function PolicyTuningView({
  policy,
  auditEntries,
  onSavePolicy,
}: PolicyTuningViewProps) {
  const [draft, setDraft] = useState<PolicyConfig>(policy);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraft(policy);
  }, [policy]);

  const weightSum = draft.weights.typing + draft.weights.navigation + draft.weights.session;
  const thresholdValid = draft.highThreshold >= draft.mediumThreshold + 15;
  const canSave = weightSum === 100 && thresholdValid && !saving;

  // Simulate reclassification impact across existing audit records
  const impactPreview = useMemo(() => {
    let low = 0;
    let medium = 0;
    let high = 0;
    for (const e of auditEntries) {
      if (e.crs >= draft.highThreshold) high += 1;
      else if (e.crs >= draft.mediumThreshold) medium += 1;
      else low += 1;
    }
    return { low, medium, high };
  }, [auditEntries, draft.highThreshold, draft.mediumThreshold]);

  const handleWeightChange = (key: keyof PolicyConfig['weights'], nextVal: number) => {
    setFeedback(null);
    const clamped = Math.max(10, Math.min(80, nextVal));
    const others = (['typing', 'navigation', 'session'] as const).filter((k) => k !== key);
    const remaining = 100 - clamped;
    const otherTotal = draft.weights[others[0]] + draft.weights[others[1]];
    const firstOther =
      otherTotal > 0
        ? Math.max(10, Math.min(remaining - 10, Math.round((draft.weights[others[0]] / otherTotal) * remaining)))
        : Math.round(remaining / 2);
    const secondOther = remaining - firstOther;

    setDraft((prev) => ({
      ...prev,
      weights: {
        ...prev.weights,
        [key]: clamped,
        [others[0]]: firstOther,
        [others[1]]: secondOther,
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await onSavePolicy(draft);
      setFeedback({
        type: 'ok',
        text: 'Partner policy updated on the Risk Engine. Live CRS scoring now uses these thresholds.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save policy.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#F4F4F8]">
            Partner Policy & Threshold Tuning
          </h1>
          <p className="text-sm text-[#9A9AB0] mt-1">
            Configure bank/UPI risk tiers, cool-down window, and multi-signal weights to balance safety against false positives.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setDraft(DEFAULT_POLICY);
              setFeedback(null);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#D1D1E0] bg-[#1D1D29] border border-[#2E2E42] rounded-lg hover:bg-[#252536] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Recommended Defaults</span>
          </button>

          <button
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] disabled:opacity-50 transition-colors"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Applying...' : 'Apply Policy to Engine'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 text-xs rounded-lg border ${
            feedback.type === 'ok'
              ? 'bg-[#1D1D29] border-[#4ADE80]/40 text-[#BBF7D0]'
              : 'bg-[#26161C] border-[#DC2626]/50 text-[#FCA5A5]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Risk Tier Thresholds & Cool-Down Duration */}
        <section className="bg-[#1D1D29] border border-[#2A2A3D] rounded-xl p-6 space-y-6">
          <h2 className="font-display text-lg font-semibold text-[#F4F4F8]">
            Intervention Tier Thresholds
          </h2>

          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#D1D1E0] font-medium">Medium Risk — Soft Warning</span>
                <span className="font-mono tabular-nums text-[#FBBF24]">
                  CRS &ge; {draft.mediumThreshold}
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={60}
                value={draft.mediumThreshold}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDraft((prev) => ({
                    ...prev,
                    mediumThreshold: val,
                    highThreshold: Math.max(prev.highThreshold, val + 15),
                  }));
                }}
                className="w-full accent-[#D97706]"
              />
              <p className="text-xs text-[#7F7F99]">
                Triggers a 10-second calm-check reflection prompt without hard-blocking the transfer.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#D1D1E0] font-medium">High Risk — Cool-Down Shield</span>
                <span className="font-mono tabular-nums text-[#F87171]">
                  CRS &ge; {draft.highThreshold}
                </span>
              </div>
              <input
                type="range"
                min={45}
                max={95}
                value={draft.highThreshold}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDraft((prev) => ({
                    ...prev,
                    highThreshold: val,
                    mediumThreshold: Math.min(prev.mediumThreshold, val - 15),
                  }));
                }}
                className="w-full accent-[#DC2626]"
              />
              <p className="text-xs text-[#7F7F99]">
                Pauses fund movement and activates the cool-down timer plus trusted-contact appeal path.
              </p>
            </div>

            <div className="space-y-2 pt-3 border-t border-[#2A2A3D]">
              <div className="flex justify-between text-xs">
                <span className="text-[#D1D1E0] font-medium">Default Cool-Down Duration</span>
                <span className="font-mono tabular-nums text-[#E06D9E]">
                  {draft.cooldownMinutes} minutes
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={30}
                step={5}
                value={draft.cooldownMinutes}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, cooldownMinutes: Number(e.target.value) }))
                }
                className="w-full accent-[#E06D9E]"
              />
              <p className="text-xs text-[#7F7F99]">
                Recommended default is 15 minutes — long enough to break scammer call urgency.
              </p>
            </div>
          </div>
        </section>

        {/* Right: Signal Weights & Live Reclassification Preview */}
        <section className="bg-[#1D1D29] border border-[#2A2A3D] rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F8]">
                Multi-Signal Weights
              </h2>
              <span className="font-mono tabular-nums text-xs text-[#4ADE80]">
                Total {weightSum}%
              </span>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#D1D1E0]">Input 01 · Touch & Typing Dynamics</span>
                  <span className="font-mono tabular-nums text-[#F4F4F8]">
                    {draft.weights.typing}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={70}
                  value={draft.weights.typing}
                  onChange={(e) => handleWeightChange('typing', Number(e.target.value))}
                  className="w-full accent-[#E06D9E]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#D1D1E0]">Input 02 · Navigation & Hesitation</span>
                  <span className="font-mono tabular-nums text-[#F4F4F8]">
                    {draft.weights.navigation}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={70}
                  value={draft.weights.navigation}
                  onChange={(e) => handleWeightChange('navigation', Number(e.target.value))}
                  className="w-full accent-[#E06D9E]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#D1D1E0]">Input 03 · Permissioned Session Context</span>
                  <span className="font-mono tabular-nums text-[#F4F4F8]">
                    {draft.weights.session}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={70}
                  value={draft.weights.session}
                  onChange={(e) => handleWeightChange('session', Number(e.target.value))}
                  className="w-full accent-[#E06D9E]"
                />
              </div>
            </div>
          </div>

          {/* Live Impact Preview */}
          <div className="pt-4 border-t border-[#2A2A3D] space-y-3">
            <div className="text-xs font-medium text-[#A1A1B5]">
              Historical Impact Preview ({auditEntries.length} ledger sessions)
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg">
                <div className="font-mono tabular-nums text-lg font-semibold text-[#4ADE80]">
                  {impactPreview.low}
                </div>
                <div className="text-[11px] text-[#8E8EA6] mt-0.5">Low · Monitor</div>
              </div>
              <div className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg">
                <div className="font-mono tabular-nums text-lg font-semibold text-[#FBBF24]">
                  {impactPreview.medium}
                </div>
                <div className="text-[11px] text-[#8E8EA6] mt-0.5">Medium · Warn</div>
              </div>
              <div className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg">
                <div className="font-mono tabular-nums text-lg font-semibold text-[#F87171]">
                  {impactPreview.high}
                </div>
                <div className="text-[11px] text-[#8E8EA6] mt-0.5">High · Cool-Down</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
