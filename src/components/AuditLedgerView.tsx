import { Fragment, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  DatabaseBackup,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  AuditLogEntry,
  ChainVerificationResult,
  LedgerKpis,
  RiskTier,
} from '../types/aegis';
import { formatInr } from '../lib/scenarios';
import { CrsSparkline, CrsTrendIndicator } from './CrsSparkline';

interface AuditLedgerViewProps {
  entries: AuditLogEntry[];
  kpis: LedgerKpis;
  highThreshold: number;
  chainStatus: ChainVerificationResult | null;
  onVerifyChain: () => Promise<void>;
  onSimulateTamper: (entryId?: string) => Promise<void>;
  onRestoreChain: () => Promise<void>;
  onClearLedger: () => Promise<void>;
  onReseedLedger: () => Promise<void>;
}

const OUTCOME_LABELS: Record<AuditLogEntry['outcome'], string> = {
  completed: 'Authorized',
  warned_proceeded: 'Warned · Confirmed',
  cooldown_active: 'Cool-Down Paused',
  cancelled_safe: 'Cancelled · Protected',
  appealed_verified: 'Appeal Verified',
  override_policy: 'Policy Override',
};

export function AuditLedgerView({
  entries,
  kpis,
  highThreshold,
  chainStatus,
  onVerifyChain,
  onSimulateTamper,
  onRestoreChain,
  onClearLedger,
  onReseedLedger,
}: AuditLedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | RiskTier>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (tierFilter !== 'all' && entry.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        entry.id.toLowerCase().includes(q) ||
        entry.maskedPayee.toLowerCase().includes(q) ||
        entry.scenarioLabel.toLowerCase().includes(q) ||
        entry.entryHash.toLowerCase().includes(q)
      );
    });
  }, [entries, searchQuery, tierFilter]);

  const runAction = async (name: string, fn: () => Promise<void>) => {
    setBusyAction(name);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Integrity Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#F4F4F8]">
            Tamper-Evident Audit Ledger
          </h1>
          <p className="text-sm text-[#9A9AB0] mt-1">
            Every CRS decision is SHA-256 hash-chained and signed server-side with HMAC-SHA256. Test live tamper detection below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runAction('verify', onVerifyChain)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Verify Chain Integrity</span>
          </button>

          {chainStatus && !chainStatus.valid ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction('restore', onRestoreChain)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#4ADE80] bg-[#16A34A]/15 border border-[#16A34A]/40 rounded-lg hover:bg-[#16A34A]/25 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore Clean Chain</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busyAction !== null || entries.length === 0}
              onClick={() => runAction('tamper', () => onSimulateTamper())}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#FCA5A5] bg-[#DC2626]/10 border border-[#DC2626]/40 rounded-lg hover:bg-[#DC2626]/20 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Simulate Tamper Attack</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-[#1D1D29] border border-[#2A2A3D] rounded-xl flex flex-col justify-between">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-xs text-[#8E8EA6]">Transactions Assessed</div>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="font-mono tabular-nums text-2xl font-semibold text-[#F4F4F8]">
                  {kpis.totalAssessed}
                </span>
                <CrsTrendIndicator entries={entries} />
              </div>
            </div>
            <div className="text-right text-xs text-[#787891] font-mono tabular-nums">
              Avg {kpis.avgCrs}/100
            </div>
          </div>
          <CrsSparkline
            entries={entries}
            highThreshold={highThreshold}
            gradientId="ledger-crs-spark"
          />
        </div>

        <div className="p-4 bg-[#1D1D29] border border-[#2A2A3D] rounded-xl">
          <div className="text-xs text-[#8E8EA6]">High-Risk Interceptions</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#F87171] mt-1">
            {kpis.highRiskInterceptions}
          </div>
          <div className="text-xs text-[#787891] mt-1">Cool-down triggered</div>
        </div>

        <div className="p-4 bg-[#1D1D29] border border-[#2A2A3D] rounded-xl">
          <div className="text-xs text-[#8E8EA6]">Prevented Loss Value</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#4ADE80] mt-1">
            {formatInr(kpis.protectedValueInr)}
          </div>
          <div className="text-xs text-[#787891] mt-1">Paused or cancelled</div>
        </div>

        <div className="p-4 bg-[#1D1D29] border border-[#2A2A3D] rounded-xl">
          <div className="text-xs text-[#8E8EA6]">Verified Appeal Rate</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#E06D9E] mt-1">
            {kpis.falsePositiveRatePct}%
          </div>
          <div className="text-xs text-[#787891] mt-1">User-confirmed overrides</div>
        </div>
      </div>

      {/* Cryptographic Verification Result Banner */}
      {chainStatus && (
        <div
          role="status"
          className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            chainStatus.valid
              ? 'bg-[#1D1D29] border-[#16A34A]/40 text-[#D1D1E0]'
              : 'bg-[#26161C] border-[#DC2626]/60 text-[#FECACA]'
          }`}
        >
          <div className="flex items-start gap-3">
            {chainStatus.valid ? (
              <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertOctagon className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="space-y-1">
              <div className="font-semibold text-sm">
                {chainStatus.valid
                  ? 'Cryptographic Ledger Integrity Verified'
                  : `Tampering Detected at Record ${chainStatus.brokenEntryId}`}
              </div>
              <p>{chainStatus.reason}</p>
              {!chainStatus.valid && chainStatus.expectedHash && chainStatus.actualHash && (
                <div className="font-mono text-[11px] pt-1 space-y-0.5 text-[#FCA5A5]">
                  <div>Expected SHA-256: {chainStatus.expectedHash.slice(0, 36)}...</div>
                  <div>Stored SHA-256:   {chainStatus.actualHash.slice(0, 36)}...</div>
                </div>
              )}
            </div>
          </div>

          <div className="font-mono tabular-nums text-[11px] text-[#8E8EA6] shrink-0">
            Checked {chainStatus.checkedEntries} entries
          </div>
        </div>
      )}

      {/* Search, Tier Filter & Table Actions */}
      <div className="bg-[#1D1D29] border border-[#2A2A3D] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#2A2A3D] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-3.5 h-3.5 text-[#787891] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, masked payee, scenario, hash..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#14141D] border border-[#2E2E42] rounded-lg text-[#F4F4F8] placeholder:text-[#666680] focus:outline-none focus:border-[#E06D9E]"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-[#14141D] border border-[#2A2A3D] rounded-lg">
              {(['all', 'low', 'medium', 'high'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setTierFilter(tier)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                    tierFilter === tier
                      ? 'bg-[#2A2A3E] text-[#F4F4F8]'
                      : 'text-[#8E8EA6] hover:text-[#D1D1E0]'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction('reseed', onReseedLedger)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#A1A1B5] hover:text-[#F4F4F8] transition-colors"
            >
              <DatabaseBackup className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Load Demo Data</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null || entries.length === 0}
              onClick={() => runAction('clear', onClearLedger)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#A1A1B5] hover:text-[#F87171] disabled:opacity-40 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Ledger</span>
            </button>
          </div>
        </div>

        {/* Ledger Data Grid */}
        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#D1D1E0] font-medium">
              {entries.length === 0
                ? 'Audit ledger is empty.'
                : 'No records match your current search or tier filter.'}
            </p>
            <p className="text-xs text-[#8E8EA6]">
              {entries.length === 0
                ? 'Run a transfer in the Live Workbench or load sample hackathon records.'
                : 'Try resetting the search input or selecting All risk tiers.'}
            </p>
            {entries.length === 0 && (
              <button
                type="button"
                onClick={() => runAction('reseed', onReseedLedger)}
                className="px-4 py-2 text-xs font-medium text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] transition-colors"
              >
                Load Sample Audit Records
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#2A2A3D] text-xs text-[#8E8EA6] bg-[#181823]">
                  <th className="py-3 px-4 font-medium">Ref ID</th>
                  <th className="py-3 px-4 font-medium">Masked Payee & Scenario</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium text-right">CRS</th>
                  <th className="py-3 px-4 font-medium">Tier & Outcome</th>
                  <th className="py-3 px-4 font-medium text-right">Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252536] text-xs">
                {filteredEntries.map((entry) => {
                  const isExpanded = expandedId === entry.id;
                  const tierColor =
                    entry.tier === 'high'
                      ? 'text-[#F87171]'
                      : entry.tier === 'medium'
                        ? 'text-[#FBBF24]'
                        : 'text-[#4ADE80]';
                  const isBroken =
                    entry.tampered || chainStatus?.brokenEntryId === entry.id;

                  return (
                    <Fragment key={entry.id}>
                      <tr
                        className={`transition-colors hover:bg-[#232333] ${
                          isBroken ? 'bg-[#DC2626]/10' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono tabular-nums text-[#D1D1E0] whitespace-nowrap">
                          <div>{entry.id}</div>
                          <div className="text-[11px] text-[#787891]">
                            {new Date(entry.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[#F4F4F8] font-medium">
                            {entry.maskedPayee}
                          </div>
                          <div className="text-[#8E8EA6] mt-0.5">
                            {entry.channel} · {entry.scenarioLabel}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F4F4F8] whitespace-nowrap">
                          {formatInr(entry.amountInr)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                          <span className={tierColor}>{entry.crs}</span>
                          <span className="text-[#6E6E87]">/100</span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`font-medium capitalize ${tierColor}`}>
                            {entry.tier}
                          </span>
                          <span className="mx-1.5 text-[#52526B]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[#C7C7D8]">
                            {isBroken ? 'TAMPERED' : OUTCOME_LABELS[entry.outcome]}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                            className="inline-flex items-center gap-1 text-[#E06D9E] hover:text-[#F3A6C6] transition-colors"
                          >
                            <span>{isExpanded ? 'Hide' : 'Inspect'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#14141D]">
                          <td colSpan={6} className="p-4 border-t border-[#2A2A3D]">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-[11px]">
                              <div>
                                <div className="font-sans text-[#8E8EA6] mb-1">
                                  Previous Block Hash (SHA-256)
                                </div>
                                <div className="text-[#B8B8CE] break-all">{entry.prevHash}</div>
                              </div>
                              <div>
                                <div className="font-sans text-[#8E8EA6] mb-1">
                                  Current Entry Hash (SHA-256)
                                </div>
                                <div className="text-[#E06D9E] break-all">{entry.entryHash}</div>
                              </div>
                              <div>
                                <div className="font-sans text-[#8E8EA6] mb-1">
                                  Server HMAC-SHA256 Signature
                                </div>
                                <div className="text-[#4ADE80] break-all">
                                  {entry.hmacSignature}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
