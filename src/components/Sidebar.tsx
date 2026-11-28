import {
  Activity,
  FileCheck2,
  Lock,
  PhoneCall,
  Shield,
  SlidersHorizontal,
} from 'lucide-react';
import type { ConsentSettings, LedgerKpis, WorkspaceView } from '../types/aegis';
import { formatInr } from '../lib/scenarios';

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  consent: ConsentSettings;
  kpis: LedgerKpis;
  chainValid: boolean;
}

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  description: string;
  icon: typeof Activity;
}> = [
  {
    id: 'workbench',
    label: 'Live Workbench',
    description: 'Simulator & CRS stream',
    icon: Activity,
  },
  {
    id: 'gatekeeper',
    label: 'AI Gatekeeper',
    description: 'Call screening & scam alert',
    icon: PhoneCall,
  },
  {
    id: 'vault',
    label: 'Privacy & Vault',
    description: 'AES-256-GCM & consent',
    icon: Lock,
  },
  {
    id: 'ledger',
    label: 'Audit Ledger',
    description: 'Hash chain & integrity',
    icon: FileCheck2,
  },
  {
    id: 'policy',
    label: 'Partner Policy',
    description: 'Thresholds & weights',
    icon: SlidersHorizontal,
  },
];

export function Sidebar({
  activeView,
  onSelectView,
  consent,
  kpis,
  chainValid,
}: SidebarProps) {
  const activeSensorsCount = [
    consent.typingDynamics,
    consent.navigationPatterns,
    consent.sessionContext,
  ].filter(Boolean).length;

  return (
    <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#2A2A3D] bg-[#171722] flex flex-col justify-between">
      <div>
        {/* Brand Wordmark */}
        <div className="px-6 py-5 border-b border-[#2A2A3D] flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-[#E06D9E]/15 border border-[#E06D9E]/40 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-[#E06D9E]" aria-hidden="true" />
          </div>
          <span className="font-display text-xl font-semibold tracking-tight text-[#F4F4F8] whitespace-nowrap">
            AegisMind
          </span>
        </div>

        {/* Navigation Rail */}
        <nav aria-label="Workspace Navigation" className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-left transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E06D9E] ${
                  isActive
                    ? 'bg-[#252536] text-[#F4F4F8]'
                    : 'text-[#A1A1B5] hover:bg-[#1F1F2E] hover:text-[#F4F4F8]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#E06D9E]' : 'text-[#787891]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight">{item.label}</div>
                  <div className="hidden lg:block text-xs text-[#7F7F99] mt-0.5 truncate">
                    {item.description}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Quiet Operational Summary (Desktop Sidebar Footer) */}
      <div className="hidden lg:block p-5 border-t border-[#2A2A3D] space-y-4">
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-[#9A9AB0]">
            <span>Consented Sensors</span>
            <span className="font-mono tabular-nums text-[#F4F4F8]">
              {activeSensorsCount} / 3
            </span>
          </div>
          <div className="flex items-center justify-between text-[#9A9AB0]">
            <span>Funds Protected</span>
            <span className="font-mono tabular-nums text-[#16A34A]">
              {formatInr(kpis.protectedValueInr)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#9A9AB0]">
            <span>Audit Hash Chain</span>
            <span
              className={`font-medium ${
                chainValid ? 'text-[#16A34A]' : 'text-[#DC2626]'
              }`}
            >
              {chainValid ? 'Verified' : 'Tamper Alert'}
            </span>
          </div>
        </div>

        <div className="pt-3 border-t border-[#2A2A3D] text-xs text-[#787891]">
          <p className="font-medium text-[#A1A1B5]">Team Code Titans</p>
          <p className="mt-0.5">Anti-Coercion Payment Shield</p>
        </div>
      </div>
    </aside>
  );
}
