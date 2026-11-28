import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EyeOff, ShieldCheck } from 'lucide-react';
import type {
  BehavioralBaseline,
  PolicyConfig,
  RiskAssessment,
  SanitizedTelemetry,
  TelemetryPoint,
} from '../types/aegis';

interface LiveAnalyticsPanelProps {
  assessment: RiskAssessment | null;
  telemetry: SanitizedTelemetry;
  baseline: BehavioralBaseline;
  policy: PolicyConfig;
  history: TelemetryPoint[];
}

function getTierMeta(tier: 'low' | 'medium' | 'high') {
  if (tier === 'high') {
    return {
      label: 'High Risk · Cool-Down Trigger',
      textClass: 'text-[#F87171]',
      barClass: 'bg-[#DC2626]',
      strokeColor: '#DC2626',
    };
  }
  if (tier === 'medium') {
    return {
      label: 'Medium Risk · Soft Warning',
      textClass: 'text-[#FBBF24]',
      barClass: 'bg-[#D97706]',
      strokeColor: '#D97706',
    };
  }
  return {
    label: 'Low Risk · Silent Monitor',
    textClass: 'text-[#4ADE80]',
    barClass: 'bg-[#16A34A]',
    strokeColor: '#E06D9E',
  };
}

export function LiveAnalyticsPanel({
  assessment,
  telemetry,
  baseline,
  policy,
  history,
}: LiveAnalyticsPanelProps) {
  const crs = assessment?.crs ?? 0;
  const tier = assessment?.tier ?? 'low';
  const confidence = assessment?.confidence ?? 0;
  const tierMeta = getTierMeta(tier);

  const signalRows = [
    {
      label: 'Typing Cadence Deviation',
      score: assessment?.signals.typingDeviation ?? 0,
      enabled: telemetry.consent.typingDynamics,
      metric: telemetry.consent.typingDynamics
        ? `${telemetry.avgFlightTimeMs}ms vs ${baseline.avgFlightTimeMs}ms baseline`
        : 'Sensor paused by consent',
    },
    {
      label: 'Error & Backspace Surge',
      score: assessment?.signals.backspaceSurge ?? 0,
      enabled: telemetry.consent.typingDynamics,
      metric: telemetry.consent.typingDynamics
        ? `${Math.round(telemetry.backspaceRatio * 100)}% vs ${Math.round(
            baseline.normalBackspaceRatio * 100
          )}% baseline`
        : 'Sensor paused by consent',
    },
    {
      label: 'Navigation & Hesitation Jitter',
      score: assessment?.signals.navigationJitter ?? 0,
      enabled: telemetry.consent.navigationPatterns,
      metric: telemetry.consent.navigationPatterns
        ? `${telemetry.hesitationLoops} loops · ${telemetry.pointerJitterIndex} jitter idx`
        : 'Sensor paused by consent',
    },
    {
      label: 'Session Context Pressure',
      score: assessment?.signals.sessionPressure ?? 0,
      enabled: telemetry.consent.sessionContext,
      metric: telemetry.consent.sessionContext
        ? `${telemetry.activeUnknownCall ? 'Active call' : 'No call'} · ${telemetry.tabSwitchCount} tab switches`
        : 'Sensor paused by consent',
    },
  ];

  return (
    <section
      aria-label="Real-Time Behavioral Analytics"
      className="bg-[#1D1D29] border border-[#2A2A3D] rounded-xl flex flex-col divide-y divide-[#2A2A3D]"
    >
      {/* Focal Anchor: Live CRS Readout & Streaming Chart */}
      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs text-[#9A9AB0]">Coercion Risk Score (CRS)</div>
            <div className="flex items-baseline gap-3 mt-1">
              <span className="font-mono tabular-nums text-5xl font-semibold text-[#F4F4F8] leading-none">
                {crs}
              </span>
              <span className="font-mono tabular-nums text-sm text-[#787891]">/ 100</span>
            </div>
            <div className={`text-sm font-medium mt-2 ${tierMeta.textClass}`}>
              {tierMeta.label}
            </div>
          </div>

          <div className="text-right space-y-1 text-xs">
            <div className="text-[#9A9AB0]">
              Engine Confidence{' '}
              <span className="font-mono tabular-nums text-[#F4F4F8] font-medium ml-1">
                {confidence}%
              </span>
            </div>
            <div className="text-[#9A9AB0]">
              Keystroke Samples{' '}
              <span className="font-mono tabular-nums text-[#F4F4F8] font-medium ml-1">
                {telemetry.keystrokeCount}
              </span>
            </div>
            <div className="text-[#787891] font-mono tabular-nums">
              HMAC {assessment?.signature ? `${assessment.signature.slice(0, 12)}...` : 'pending'}
            </div>
          </div>
        </div>

        {/* Real-Time Streaming CRS Area Chart */}
        <div className="h-44 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
              <defs>
                <linearGradient id="crsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#E06D9E" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#E06D9E" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#262638" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="time"
                tick={{ fill: '#787891', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 35, 70, 100]}
                tick={{ fill: '#787891', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#14141D',
                  borderColor: '#34344B',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontFamily: 'JetBrains Mono',
                }}
                labelStyle={{ color: '#A1A1B5' }}
              />
              <ReferenceLine
                y={policy.mediumThreshold}
                stroke="#D97706"
                strokeDasharray="4 4"
                strokeOpacity={0.65}
              />
              <ReferenceLine
                y={policy.highThreshold}
                stroke="#DC2626"
                strokeDasharray="4 4"
                strokeOpacity={0.75}
              />
              <Area
                type="monotone"
                dataKey="crs"
                name="CRS"
                stroke={tierMeta.strokeColor}
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#crsFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4-Signal Deviation Breakdown */}
      <div className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#F4F4F8]">
            Multi-Signal Deviation Breakdown
          </h3>
          <span className="text-xs text-[#8E8EA6]">
            No single metric locks alone
          </span>
        </div>

        <div className="space-y-3.5">
          {signalRows.map((row) => {
            const barColor = !row.enabled
              ? 'bg-[#34344B]'
              : row.score >= 70
                ? 'bg-[#DC2626]'
                : row.score >= 40
                  ? 'bg-[#D97706]'
                  : 'bg-[#E06D9E]';

            return (
              <div key={row.label} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={row.enabled ? 'text-[#E4E4F0] font-medium' : 'text-[#6E6E87]'}>
                    {row.label}
                  </span>
                  <span className="font-mono tabular-nums text-[#9A9AB0]">
                    {row.metric} ·{' '}
                    <span className="text-[#F4F4F8] font-medium">{row.score}</span>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#14141D] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${barColor}`}
                    style={{ width: `${row.enabled ? row.score : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Zero-Raw-Data Sanitized Payload Inspector */}
      <div className="p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F4F8]">
            <EyeOff className="w-4 h-4 text-[#E06D9E]" aria-hidden="true" />
            <span>Zero-Raw-Data Payload Proof</span>
          </div>
          <span className="flex items-center gap-1.5 text-xs text-[#4ADE80]">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Zod Strict Verified</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
          <div className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg space-y-1">
            <div className="text-[#8E8EA6] font-sans font-medium mb-1.5">
              Excluded Sensitive Inputs
            </div>
            <div className="flex justify-between text-[#9A9AB0]">
              <span>keystrokes_raw</span>
              <span className="text-[#4ADE80]">REDACTED</span>
            </div>
            <div className="flex justify-between text-[#9A9AB0]">
              <span>upi_pin_digits</span>
              <span className="text-[#4ADE80]">NEVER READ</span>
            </div>
            <div className="flex justify-between text-[#9A9AB0]">
              <span>call_audio_stream</span>
              <span className="text-[#4ADE80]">BLOCKED</span>
            </div>
          </div>

          <div className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg space-y-1 tabular-nums">
            <div className="text-[#8E8EA6] font-sans font-medium mb-1.5">
              Transmitted Numeric Vector
            </div>
            <div className="flex justify-between text-[#C7C7D8]">
              <span>flight_ms / hold_ms</span>
              <span>
                {telemetry.avgFlightTimeMs} / {telemetry.avgHoldTimeMs}
              </span>
            </div>
            <div className="flex justify-between text-[#C7C7D8]">
              <span>backspace_ratio</span>
              <span>{telemetry.backspaceRatio.toFixed(3)}</span>
            </div>
            <div className="flex justify-between text-[#C7C7D8]">
              <span>jitter / call_flag</span>
              <span>
                {telemetry.pointerJitterIndex} / {String(telemetry.activeUnknownCall)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
