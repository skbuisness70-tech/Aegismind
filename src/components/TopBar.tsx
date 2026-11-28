import { RotateCcw, Sliders } from 'lucide-react';
import type { BehavioralBaseline, WorkspaceView } from '../types/aegis';

interface TopBarProps {
  activeView: WorkspaceView;
  baseline: BehavioralBaseline;
  onOpenCalibration: () => void;
  onResetSession: () => void;
}

const VIEW_LABELS: Record<WorkspaceView, string> = {
  gatekeeper: 'AI Gatekeeper',
  workbench: 'Live Workbench',
  vault: 'Privacy & Encryption Vault',
  ledger: 'Tamper-Evident Audit Ledger',
  policy: 'Partner Policy Controls',
};

export function TopBar({
  activeView,
  baseline,
  onOpenCalibration,
  onResetSession,
}: TopBarProps) {
  return (
    <header className="h-16 px-6 border-b border-[#2A2A3D] bg-[#14141D] flex items-center justify-between gap-8 shrink-0">
      {/* Left: Contextual Breadcrumb */}
      <div className="flex items-center gap-2 text-sm min-w-0">
        <span className="text-[#8E8EA6] whitespace-nowrap shrink-0">AegisMind</span>
        <span className="text-[#4B4B66]" aria-hidden="true">/</span>
        <span className="text-[#F4F4F8] font-medium truncate">
          {VIEW_LABELS[activeView]}
        </span>
        <span className="hidden xl:inline text-[#4B4B66]" aria-hidden="true">·</span>
        <span className="hidden xl:inline text-xs text-[#8E8EA6] whitespace-nowrap">
          {baseline.source === 'user_calibrated'
            ? 'Custom AES-256 baseline active'
            : 'Pre-calibrated baseline active'}
        </span>
      </div>

      {/* Right: 2 Crisp Single-Line Actions */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onResetSession}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#D1D1E0] bg-[#1D1D29] border border-[#2E2E42] rounded-lg hover:bg-[#252536] hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E]"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Session</span>
        </button>

        <button
          type="button"
          onClick={onOpenCalibration}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E]"
        >
          <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Calibrate Baseline</span>
        </button>
      </div>
    </header>
  );
}
