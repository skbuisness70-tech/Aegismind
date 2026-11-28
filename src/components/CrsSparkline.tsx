import { useMemo } from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  YAxis,
} from 'recharts';
import type { AuditLogEntry, RiskTier } from '../types/aegis';

interface CrsSparklineProps {
  entries: AuditLogEntry[];
  highThreshold: number;
  gradientId: string;
}

interface SparklinePoint {
  id: string;
  crs: number;
  tier: RiskTier;
  scenarioLabel: string;
  sessionNum: number;
}

export interface CrsTrendSummary {
  direction: 'up' | 'down' | 'steady' | 'insufficient';
  sampleCount: number;
  earlierAvg: number;
  recentAvg: number;
  delta: number;
  shortLabel: string;
  colorClass: string;
  tooltipTitle: string;
  tooltipDescription: string;
}

export function computeCrsTrend(entries: AuditLogEntry[]): CrsTrendSummary {
  const recentTen = entries.slice(0, 10).reverse();
  const sampleCount = recentTen.length;

  if (sampleCount < 2) {
    return {
      direction: 'insufficient',
      sampleCount,
      earlierAvg: 0,
      recentAvg: 0,
      delta: 0,
      shortLabel: sampleCount === 1 ? '1 session' : 'Awaiting sessions',
      colorClass: 'text-[#8E8EA6]',
      tooltipTitle: 'Insufficient Session History',
      tooltipDescription:
        'Record at least 2 assessed sessions to calculate whether coercion risk is trending upwards or stabilizing.',
    };
  }

  const recentWindowSize = sampleCount >= 6 ? 3 : Math.max(1, Math.floor(sampleCount / 2));
  const split = sampleCount - recentWindowSize;
  const earlierSlice = recentTen.slice(0, split);
  const recentSlice = recentTen.slice(split);

  const earlierAvg = Math.round(
    earlierSlice.reduce((sum, e) => sum + e.crs, 0) / Math.max(1, earlierSlice.length)
  );
  const recentAvg = Math.round(
    recentSlice.reduce((sum, e) => sum + e.crs, 0) / Math.max(1, recentSlice.length)
  );
  const delta = recentAvg - earlierAvg;

  if (delta <= -5) {
    return {
      direction: 'down',
      sampleCount,
      earlierAvg,
      recentAvg,
      delta,
      shortLabel: `Stabilizing (${delta} pts)`,
      colorClass: 'text-[#4ADE80]',
      tooltipTitle: 'Coercion Risk Stabilizing',
      tooltipDescription: `Recent avg CRS (${recentAvg}) fell ${Math.abs(delta)} pts compared to earlier sessions (${earlierAvg}) across the last ${sampleCount} entries, indicating shield stabilization.`,
    };
  }

  if (delta >= 5) {
    return {
      direction: 'up',
      sampleCount,
      earlierAvg,
      recentAvg,
      delta,
      shortLabel: `Trending up (+${delta} pts)`,
      colorClass: 'text-[#F87171]',
      tooltipTitle: 'Coercion Risk Trending Upwards',
      tooltipDescription: `Recent avg CRS (${recentAvg}) climbed +${delta} pts compared to earlier sessions (${earlierAvg}) across the last ${sampleCount} entries, signaling elevated pressure.`,
    };
  }

  return {
    direction: 'steady',
    sampleCount,
    earlierAvg,
    recentAvg,
    delta,
    shortLabel: 'Steady baseline',
    colorClass: 'text-[#A1A1B5]',
    tooltipTitle: 'Coercion Risk Steady',
    tooltipDescription: `Recent avg CRS (${recentAvg}) stayed within ${Math.abs(delta)} pts of earlier sessions (${earlierAvg}) across the last ${sampleCount} entries.`,
  };
}

export function CrsTrendIndicator({ entries }: { entries: AuditLogEntry[] }) {
  const trend = useMemo(() => computeCrsTrend(entries), [entries]);

  const Icon =
    trend.direction === 'up'
      ? TrendingUp
      : trend.direction === 'down'
        ? TrendingDown
        : Minus;

  return (
    <span className="relative inline-flex items-center group">
      <button
        type="button"
        aria-label={`${trend.tooltipTitle}: ${trend.tooltipDescription}`}
        className={`inline-flex items-center justify-center w-6 h-6 rounded-md transition-colors hover:bg-[#262638] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E] ${trend.colorClass}`}
      >
        <Icon className="w-4 h-4" aria-hidden="true" />
      </button>

      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 bottom-full mb-2 z-30 w-64 p-3 bg-[#14141D] border border-[#34344B] rounded-lg shadow-xl text-left"
      >
        <span className="flex items-center justify-between gap-2 text-xs font-semibold">
          <span className={trend.colorClass}>{trend.tooltipTitle}</span>
          {trend.direction !== 'insufficient' && (
            <span className="font-mono tabular-nums text-[11px] text-[#D1D1E0]">
              {trend.delta > 0 ? `+${trend.delta}` : trend.delta} pts
            </span>
          )}
        </span>
        <span className="block text-[11px] text-[#B3B3C8] leading-relaxed mt-1">
          {trend.tooltipDescription}
        </span>
      </span>
    </span>
  );
}

function getDotColor(crs: number, tier: RiskTier, highThreshold: number): string {
  if (crs >= highThreshold || tier === 'high') return '#F87171';
  if (tier === 'medium') return '#FBBF24';
  return '#4ADE80';
}

function getTierTextClass(tier: RiskTier): string {
  if (tier === 'high') return 'text-[#F87171]';
  if (tier === 'medium') return 'text-[#FBBF24]';
  return 'text-[#4ADE80]';
}

interface CustomDotProps {
  cx?: number;
  cy?: number;
  payload?: SparklinePoint;
  highThreshold: number;
  active?: boolean;
}

function RiskTierDot({ cx, cy, payload, highThreshold, active }: CustomDotProps) {
  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) return null;
  const fill = getDotColor(payload.crs, payload.tier, highThreshold);
  return (
    <circle
      cx={cx}
      cy={cy}
      r={active ? 4.5 : 3}
      fill={fill}
      stroke="#1D1D29"
      strokeWidth={active ? 2 : 1.5}
    />
  );
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: SparklinePoint }>;
}

function SparklineTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="px-2.5 py-2 bg-[#14141D] border border-[#34344B] rounded-lg shadow-lg text-[11px] leading-snug pointer-events-none">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono tabular-nums text-[#9A9AB0]">{point.id}</span>
        <span className={`font-mono tabular-nums font-semibold ${getTierTextClass(point.tier)}`}>
          CRS {point.crs}
        </span>
      </div>
      <div className="text-[#E4E4F0] mt-0.5 truncate max-w-[165px]">
        {point.scenarioLabel}
      </div>
    </div>
  );
}

export function CrsSparkline({
  entries,
  highThreshold,
  gradientId,
}: CrsSparklineProps) {
  // Latest 10 sessions in chronological left-to-right order (oldest -> newest)
  const data = useMemo<SparklinePoint[]>(() => {
    const recent = entries.slice(0, 10).reverse();
    return recent.map((entry, idx) => ({
      id: entry.id,
      crs: entry.crs,
      tier: entry.tier,
      scenarioLabel: entry.scenarioLabel,
      sessionNum: idx + 1,
    }));
  }, [entries]);

  const trend = useMemo(() => {
    const summary = computeCrsTrend(entries);
    return { label: summary.shortLabel, colorClass: summary.colorClass };
  }, [entries]);

  if (data.length === 0) {
    return (
      <div className="mt-3 pt-2.5 border-t border-[#262638] flex items-center justify-between text-[11px] text-[#787891]">
        <span>Last 10 CRS trend</span>
        <span>Awaiting sessions</span>
      </div>
    );
  }

  return (
    <div className="mt-3 pt-2.5 border-t border-[#262638] space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[#7E7E98]">Last {data.length} sessions</span>
        <span className={`font-mono tabular-nums ${trend.colorClass}`}>{trend.label}</span>
      </div>

      <div
        className="h-11 w-full"
        aria-label={`CRS trend across last ${data.length} sessions: ${trend.label}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 5, right: 4, left: 4, bottom: 4 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#E06D9E" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#E06D9E" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <YAxis domain={[0, 100]} hide />
            <ReferenceLine
              y={highThreshold}
              stroke="#DC2626"
              strokeDasharray="2 3"
              strokeOpacity={0.45}
            />
            <Tooltip
              content={<SparklineTooltip />}
              cursor={{ stroke: '#43435E', strokeWidth: 1, strokeDasharray: '2 2' }}
            />
            <Area
              type="monotone"
              dataKey="crs"
              stroke="#E06D9E"
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              fillOpacity={1}
              isAnimationActive={false}
              dot={(props) => (
                <RiskTierDot
                  key={props.payload?.id ?? props.index}
                  cx={props.cx}
                  cy={props.cy}
                  payload={props.payload}
                  highThreshold={highThreshold}
                />
              )}
              activeDot={(props) => (
                <RiskTierDot
                  cx={props.cx}
                  cy={props.cy}
                  payload={props.payload}
                  highThreshold={highThreshold}
                  active
                />
              )}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
