import { useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { BehavioralBaseline, ConsentSettings, VaultRecord } from '../types/aegis';

interface PrivacyVaultViewProps {
  vault: VaultRecord | null;
  baseline: BehavioralBaseline;
  consent: ConsentSettings;
  securityMeta: {
    hmacKeyFingerprint: string;
    schemaValidation: string;
    rateLimitPerMin: number;
  } | null;
  onToggleConsent: (key: keyof ConsentSettings) => void;
  onRotateKey: () => Promise<void>;
  onShredVault: () => Promise<void>;
  onOpenCalibration: () => void;
}

export function PrivacyVaultView({
  vault,
  baseline,
  consent,
  securityMeta,
  onToggleConsent,
  onRotateKey,
  onShredVault,
  onOpenCalibration,
}: PrivacyVaultViewProps) {
  const [showPlaintext, setShowPlaintext] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [shredding, setShredding] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleRotate = async () => {
    setRotating(true);
    setStatusMessage(null);
    try {
      await onRotateKey();
      setStatusMessage('Fresh 256-bit AES-GCM key generated and baseline re-encrypted with new 96-bit IV.');
    } finally {
      setRotating(false);
    }
  };

  const handleShred = async () => {
    setShredding(true);
    setStatusMessage(null);
    try {
      await onShredVault();
      setStatusMessage(
        'Cryptographic erasure completed. Previous key and ciphertext overwritten and reset to neutral baseline.'
      );
    } finally {
      setShredding(false);
    }
  };

  const consentItems: Array<{
    key: keyof ConsentSettings;
    title: string;
    description: string;
    captured: string;
    excluded: string;
  }> = [
    {
      key: 'typingDynamics',
      title: 'Input 01 · Touch & Typing Dynamics',
      description: 'Measures inter-keystroke flight intervals, key hold duration, and correction ratio.',
      captured: 'Numeric ms timing deltas & backspace ratio',
      excluded: 'Zero raw characters, passwords, or UPI PIN digits',
    },
    {
      key: 'navigationPatterns',
      title: 'Input 02 · Navigation & Motor Patterns',
      description: 'Detects hesitation loops, erratic pointer reversals, and rushed field hopping.',
      captured: 'Pointer velocity jitter & field focus counts',
      excluded: 'Zero screen recordings or full DOM snapshots',
    },
    {
      key: 'sessionContext',
      title: 'Input 03 · Permissioned Session Context',
      description: 'Tracks foreground/background switching, unknown-call metadata flag, and amount deviation.',
      captured: 'Boolean call state & tab visibility count',
      excluded: 'Zero raw microphone audio or call content',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#F4F4F8]">
            Privacy & Cryptographic Vault
          </h1>
          <p className="text-sm text-[#9A9AB0] mt-1">
            On-device Web Crypto AES-256-GCM encryption for behavioral baselines paired with granular opt-in consent.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={rotating}
            onClick={handleRotate}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#F4F4F8] bg-[#1D1D29] border border-[#2E2E42] rounded-lg hover:bg-[#262638] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Rotate 256-Bit Key</span>
          </button>

          <button
            type="button"
            disabled={shredding}
            onClick={handleShred}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#FCA5A5] bg-[#DC2626]/10 border border-[#DC2626]/40 rounded-lg hover:bg-[#DC2626]/20 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cryptographic Erase</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="px-4 py-3 text-xs text-[#E4E4F0] bg-[#1D1D29] border border-[#E06D9E]/40 rounded-lg flex items-center gap-2.5"
        >
          <ShieldCheck className="w-4 h-4 text-[#E06D9E] shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Two-Column Split: Encrypted Vault Record + Granular Consent Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        {/* Left: Live AES-256-GCM Ciphertext Inspector */}
        <section className="bg-[#1D1D29] border border-[#2A2A3D] rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-[#E06D9E]" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-[#F4F4F8]">
                  Encrypted Baseline Vector
                </h2>
              </div>
              <span className="font-mono text-xs text-[#4ADE80]">AES-256-GCM Active</span>
            </div>

            {vault ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg">
                    <div className="text-[#8E8EA6]">Key Fingerprint</div>
                    <div className="font-mono tabular-nums text-[#F4F4F8] mt-1 truncate">
                      {vault.keyFingerprint}
                    </div>
                  </div>
                  <div className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg">
                    <div className="text-[#8E8EA6]">Key Rotations · Cipher Size</div>
                    <div className="font-mono tabular-nums text-[#F4F4F8] mt-1">
                      {vault.rotationCount} rotations · {vault.byteLength} bytes
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between text-[#8E8EA6]">
                    <span>Random 96-Bit Initialization Vector (Base64)</span>
                    <span className="font-mono tabular-nums text-[#C7C7D8]">{vault.ivBase64}</span>
                  </div>
                  <div className="text-[#8E8EA6]">Stored Ciphertext Payload (Browser Local Vault)</div>
                  <pre className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg font-mono text-[11px] text-[#E06D9E] break-all whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto">
                    {vault.ciphertextBase64}
                  </pre>
                </div>

                <div className="pt-3 border-t border-[#2A2A3D] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#D1D1E0]">
                      In-Memory Decrypted Vector (Numeric Only)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPlaintext((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs text-[#E06D9E] hover:text-[#F3A6C6] transition-colors"
                    >
                      {showPlaintext ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Hide Vector</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Inspect Decrypted Vector</span>
                        </>
                      )}
                    </button>
                  </div>

                  {showPlaintext && (
                    <pre className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg font-mono text-[11px] text-[#C7C7D8] overflow-x-auto leading-relaxed">
                      {JSON.stringify(baseline, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#8E8EA6]">Initializing Web Crypto vault...</p>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenCalibration}
            className="w-full py-2.5 px-4 text-xs font-medium text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] transition-colors"
          >
            Recalibrate & Re-Encrypt My Personal Baseline
          </button>
        </section>

        {/* Right: Granular Opt-In Consent Matrix & Server Security Proofs */}
        <section className="bg-[#1D1D29] border border-[#2A2A3D] rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F4F4F8]">
                Granular Consent & Sensor Permissions
              </h2>
              <p className="text-xs text-[#9A9AB0] mt-1">
                Revoking any permission immediately zeroes that signal channel and dynamically recalibrates engine confidence.
              </p>
            </div>

            <div className="divide-y divide-[#2A2A3D] border-y border-[#2A2A3D]">
              {consentItems.map((item) => {
                const isOn = consent[item.key];
                return (
                  <div key={item.key} className="py-4 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-sm font-medium text-[#F4F4F8]">{item.title}</div>
                      <p className="text-xs text-[#9A9AB0] leading-relaxed">{item.description}</p>
                      <div className="text-[11px] text-[#7E7E98] pt-1">
                        <span className="text-[#C7C7D8]">Collected:</span> {item.captured} ·{' '}
                        <span className="text-[#4ADE80]">{item.excluded}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isOn}
                      onClick={() => onToggleConsent(item.key)}
                      className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors shrink-0 ${
                        isOn
                          ? 'bg-[#E06D9E]/15 border-[#E06D9E]/50 text-[#F3A6C6]'
                          : 'bg-[#14141D] border-[#2E2E42] text-[#787891]'
                      }`}
                    >
                      {isOn ? 'OPTED IN' : 'PAUSED'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Backend Security Hardening Summary */}
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-medium text-[#F4F4F8]">
              <KeyRound className="w-3.5 h-3.5 text-[#E06D9E]" aria-hidden="true" />
              <span>Server-Side Risk Engine Security Guarantees</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[#A1A1B5]">
              <div className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg">
                <div className="text-[#787891]">Server HMAC Key Fingerprint</div>
                <div className="font-mono text-[#F4F4F8] mt-1 truncate">
                  {securityMeta?.hmacKeyFingerprint ?? 'hmac-sha256:initializing'}
                </div>
              </div>
              <div className="p-3 bg-[#14141D] border border-[#2A2A3D] rounded-lg">
                <div className="text-[#787891]">API Boundary Guard</div>
                <div className="text-[#F4F4F8] mt-1">
                  Zod Strict + {securityMeta?.rateLimitPerMin ?? 240} req/min limit
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
