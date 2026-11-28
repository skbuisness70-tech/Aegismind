import { useRef, useState } from 'react';
import { Lock, X } from 'lucide-react';
import type { BehavioralBaseline } from '../types/aegis';

interface BaselineCalibrationModalProps {
  open: boolean;
  onClose: () => void;
  onSaveBaseline: (baseline: BehavioralBaseline) => Promise<void>;
}

const CALIBRATION_PROMPT = 'I authorize this routine transfer calmly at my own pace.';

export function BaselineCalibrationModal({
  open,
  onClose,
  onSaveBaseline,
}: BaselineCalibrationModalProps) {
  const [typedText, setTypedText] = useState('');
  const [saving, setSaving] = useState(false);

  const lastDownRef = useRef<number | null>(null);
  const keyDownMapRef = useRef<Map<string, number>>(new Map());
  const flightsRef = useRef<number[]>([]);
  const holdsRef = useRef<number[]>([]);
  const totalKeysRef = useRef(0);
  const backspacesRef = useRef(0);

  if (!open) return null;

  const resetCapture = () => {
    setTypedText('');
    lastDownRef.current = null;
    keyDownMapRef.current.clear();
    flightsRef.current = [];
    holdsRef.current = [];
    totalKeysRef.current = 0;
    backspacesRef.current = 0;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const now = performance.now();
    if (lastDownRef.current !== null) {
      const flight = now - lastDownRef.current;
      if (flight > 20 && flight < 1800) {
        flightsRef.current.push(flight);
      }
    }
    lastDownRef.current = now;
    keyDownMapRef.current.set(e.code || 'k', now);
    totalKeysRef.current += 1;
    if (e.key === 'Backspace' || e.key === 'Delete') {
      backspacesRef.current += 1;
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const now = performance.now();
    const downTs = keyDownMapRef.current.get(e.code || 'k');
    if (downTs !== undefined) {
      const hold = now - downTs;
      if (hold > 10 && hold < 900) {
        holdsRef.current.push(hold);
      }
      keyDownMapRef.current.delete(e.code || 'k');
    }
  };

  const progressPct = Math.min(
    100,
    Math.round((typedText.trim().length / Math.max(1, CALIBRATION_PROMPT.length)) * 100)
  );
  const ready = flightsRef.current.length >= 10;

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    try {
      const flights = flightsRef.current;
      const holds = holdsRef.current;
      const avgFlight = Math.round(
        flights.reduce((a, b) => a + b, 0) / Math.max(1, flights.length)
      );
      const variance = Math.round(
        Math.sqrt(
          flights.reduce((s, v) => s + (v - avgFlight) ** 2, 0) / Math.max(1, flights.length)
        )
      );
      const avgHold =
        holds.length > 0
          ? Math.round(holds.reduce((a, b) => a + b, 0) / holds.length)
          : 90;
      const backspaceRatio = Number(
        Math.min(0.25, backspacesRef.current / Math.max(1, totalKeysRef.current)).toFixed(3)
      );

      const nextBaseline: BehavioralBaseline = {
        profileId: `usr-live-${Date.now().toString(36)}`,
        calibratedAt: new Date().toISOString(),
        source: 'user_calibrated',
        avgFlightTimeMs: Math.max(55, Math.min(600, avgFlight)),
        flightTimeVarianceMs: Math.max(18, Math.min(250, variance)),
        avgHoldTimeMs: Math.max(35, Math.min(400, avgHold)),
        normalBackspaceRatio: Math.max(0.03, backspaceRatio),
        normalFieldSwitchRate: 4,
        typicalTransferLimitInr: 15000,
        sampleCount: totalKeysRef.current,
      };

      await onSaveBaseline(nextBaseline);
      resetCapture();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="calibration-title"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-[#1D1D29] border border-[#34344B] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2A2A3D] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-[#E06D9E]" aria-hidden="true" />
            <h2
              id="calibration-title"
              className="font-display text-lg font-semibold text-[#F4F4F8]"
            >
              Calibrate Personal Baseline
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              resetCapture();
              onClose();
            }}
            aria-label="Close calibration modal"
            className="p-1.5 text-[#8E8EA6] hover:text-[#F4F4F8] transition-colors rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleComplete} className="p-6 space-y-5">
          <p className="text-xs text-[#A6A6BC] leading-relaxed">
            Type the neutral phrase below at your natural relaxed pace. Only numeric rhythm intervals are captured, immediately encrypted on-device with AES-256-GCM, and never stored as text.
          </p>

          <div className="p-3.5 bg-[#14141D] border border-[#2A2A3D] rounded-lg text-sm font-mono text-[#E06D9E] select-none">
            {CALIBRATION_PROMPT}
          </div>

          <div className="space-y-2">
            <input
              type="text"
              autoFocus
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
              placeholder="Type the sentence above calmly..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#14141D] border border-[#2E2E42] rounded-lg text-[#F4F4F8] placeholder:text-[#666680] focus:outline-none focus:border-[#E06D9E]"
            />

            <div className="flex items-center justify-between text-xs text-[#8E8EA6]">
              <span>Samples captured: {flightsRef.current.length} intervals</span>
              <span className="font-mono tabular-nums text-[#F4F4F8]">{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full bg-[#14141D] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#E06D9E] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                resetCapture();
                onClose();
              }}
              className="px-4 py-2 text-xs font-medium text-[#D1D1E0] bg-[#14141D] border border-[#2E2E42] rounded-lg hover:bg-[#252536] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!ready || saving}
              className="px-4 py-2 text-xs font-medium text-[#14141D] bg-[#E06D9E] rounded-lg hover:bg-[#EA84B0] disabled:opacity-50 transition-colors"
            >
              {saving ? 'Encrypting Baseline...' : 'Encrypt & Save Baseline'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
