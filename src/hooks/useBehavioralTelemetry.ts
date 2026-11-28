import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConsentSettings, SanitizedTelemetry, ScenarioPreset } from '../types/aegis';

interface SensorAccumulator {
  lastKeyDownTs: number | null;
  activeKeyDownMap: Map<string, number>;
  flightTimes: number[];
  holdTimes: number[];
  totalKeys: number;
  backspaceKeys: number;
  lastPointerX: number | null;
  lastPointerY: number | null;
  lastPointerDx: number;
  lastPointerTs: number | null;
  jitterSamples: number[];
  reversals: number;
  fieldFocusHistory: string[];
  hesitationLoops: number;
  tabSwitchCount: number;
  sessionStartTs: number;
}

function createEmptyAccumulator(): SensorAccumulator {
  return {
    lastKeyDownTs: null,
    activeKeyDownMap: new Map(),
    flightTimes: [],
    holdTimes: [],
    totalKeys: 0,
    backspaceKeys: 0,
    lastPointerX: null,
    lastPointerY: null,
    lastPointerDx: 0,
    lastPointerTs: null,
    jitterSamples: [],
    reversals: 0,
    fieldFocusHistory: [],
    hesitationLoops: 0,
    tabSwitchCount: 0,
    sessionStartTs: performance.now(),
  };
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stdDev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const avg = mean(arr);
  const variance = arr.reduce((sum, val) => sum + (val - avg) ** 2, 0) / arr.length;
  return Math.sqrt(variance);
}

export function useBehavioralTelemetry(options: {
  consent: ConsentSettings;
  activeScenario: ScenarioPreset;
  activeUnknownCall: boolean;
  newPayeeFlag: boolean;
  amountInr: number;
}) {
  const { consent, activeScenario, activeUnknownCall, newPayeeFlag, amountInr } = options;
  const accRef = useRef<SensorAccumulator>(createEmptyAccumulator());
  const [liveTick, setLiveTick] = useState(0);

  // Track real browser tab switches / window blur when sessionContext consent is ON
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && consent.sessionContext) {
        accRef.current.tabSwitchCount += 1;
        setLiveTick((t) => t + 1);
      }
    };
    const handleBlur = () => {
      if (consent.sessionContext) {
        accRef.current.tabSwitchCount += 1;
        setLiveTick((t) => t + 1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [consent.sessionContext]);

  // Privacy-by-design: NEVER read or store event.key text; only capture timing deltas and Backspace flag
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (!consent.typingDynamics) return;
      const now = performance.now();
      const acc = accRef.current;

      if (acc.lastKeyDownTs !== null) {
        const flight = now - acc.lastKeyDownTs;
        if (flight > 15 && flight < 2200) {
          acc.flightTimes.push(flight);
          if (acc.flightTimes.length > 48) acc.flightTimes.shift();
        }
      }
      acc.lastKeyDownTs = now;
      // Use non-identifying event.code solely for pairing keydown->keyup hold duration
      acc.activeKeyDownMap.set(e.code || 'k', now);

      acc.totalKeys += 1;
      if (e.key === 'Backspace' || e.key === 'Delete') {
        acc.backspaceKeys += 1;
      }
      setLiveTick((t) => t + 1);
    },
    [consent.typingDynamics]
  );

  const onKeyUp = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (!consent.typingDynamics) return;
      const now = performance.now();
      const acc = accRef.current;
      const keyCode = e.code || 'k';
      const downTs = acc.activeKeyDownMap.get(keyCode);
      if (downTs !== undefined) {
        const hold = now - downTs;
        if (hold > 10 && hold < 1200) {
          acc.holdTimes.push(hold);
          if (acc.holdTimes.length > 48) acc.holdTimes.shift();
        }
        acc.activeKeyDownMap.delete(keyCode);
      }
    },
    [consent.typingDynamics]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!consent.navigationPatterns) return;
      const now = performance.now();
      const acc = accRef.current;
      if (acc.lastPointerX !== null && acc.lastPointerY !== null && acc.lastPointerTs !== null) {
        const dt = now - acc.lastPointerTs;
        if (dt >= 25) {
          const dx = e.clientX - acc.lastPointerX;
          const dy = e.clientY - acc.lastPointerY;
          const dist = Math.hypot(dx, dy);
          const velocity = dist / dt; // px/ms

          if (Math.sign(dx) !== 0 && Math.sign(acc.lastPointerDx) !== 0 && Math.sign(dx) !== Math.sign(acc.lastPointerDx)) {
            acc.reversals += 1;
          }
          acc.lastPointerDx = dx;
          acc.jitterSamples.push(Math.min(100, velocity * 38));
          if (acc.jitterSamples.length > 40) acc.jitterSamples.shift();

          acc.lastPointerX = e.clientX;
          acc.lastPointerY = e.clientY;
          acc.lastPointerTs = now;
        }
      } else {
        acc.lastPointerX = e.clientX;
        acc.lastPointerY = e.clientY;
        acc.lastPointerTs = now;
      }
    },
    [consent.navigationPatterns]
  );

  const onFieldFocus = useCallback(
    (fieldId: string) => {
      if (!consent.navigationPatterns) return;
      const acc = accRef.current;
      const hist = acc.fieldFocusHistory;
      // Detect A -> B -> A hesitation loop
      if (hist.length >= 2 && hist[hist.length - 2] === fieldId && hist[hist.length - 1] !== fieldId) {
        acc.hesitationLoops += 1;
      }
      hist.push(fieldId);
      if (hist.length > 30) hist.shift();
      setLiveTick((t) => t + 1);
    },
    [consent.navigationPatterns]
  );

  const resetSensors = useCallback(() => {
    accRef.current = createEmptyAccumulator();
    setLiveTick((t) => t + 1);
  }, []);

  const getSanitizedSnapshot = useCallback((): SanitizedTelemetry => {
    const acc = accRef.current;
    const overlay = activeScenario.telemetryOverlay;
    const realHasTyping = acc.totalKeys >= 4 && acc.flightTimes.length >= 2;

    // Combine real sensors with subtle oscillation when a scenario preset is active
    const wave = Math.sin(Date.now() / 1300) * 6;
    const rawFlight = realHasTyping ? mean(acc.flightTimes) : 148;
    const rawVariance = realHasTyping ? stdDev(acc.flightTimes) : 34;
    const rawHold = acc.holdTimes.length > 0 ? mean(acc.holdTimes) : 92;
    const rawBackspace = acc.totalKeys > 0 ? acc.backspaceKeys / acc.totalKeys : 0.04;
    const rawJitter =
      acc.jitterSamples.length > 0
        ? Math.min(100, mean(acc.jitterSamples) + acc.reversals * 1.4)
        : 12;

    const avgFlightTimeMs = consent.typingDynamics
      ? Math.round(
          overlay
            ? realHasTyping
              ? rawFlight * 0.4 + (overlay.avgFlightTimeMs + wave) * 0.6
              : overlay.avgFlightTimeMs + wave
            : rawFlight
        )
      : 0;

    const flightTimeVarianceMs = consent.typingDynamics
      ? Math.round(
          overlay
            ? realHasTyping
              ? rawVariance * 0.4 + (overlay.flightTimeVarianceMs + Math.abs(wave)) * 0.6
              : overlay.flightTimeVarianceMs + Math.abs(wave)
            : rawVariance
        )
      : 0;

    const avgHoldTimeMs = consent.typingDynamics
      ? Math.round(
          overlay
            ? realHasTyping
              ? rawHold * 0.4 + overlay.avgHoldTimeMs * 0.6
              : overlay.avgHoldTimeMs
            : rawHold
        )
      : 0;

    const backspaceRatio = consent.typingDynamics
      ? Number(
          Math.min(
            1,
            overlay
              ? Math.max(rawBackspace, overlay.backspaceRatio)
              : rawBackspace
          ).toFixed(3)
        )
      : 0;

    const pointerJitterIndex = consent.navigationPatterns
      ? Math.round(
          Math.min(
            100,
            overlay
              ? Math.max(rawJitter, overlay.pointerJitterIndex + wave * 0.6)
              : rawJitter
          )
        )
      : 0;

    const hesitationLoops = consent.navigationPatterns
      ? overlay
        ? Math.max(acc.hesitationLoops, overlay.hesitationLoops)
        : acc.hesitationLoops
      : 0;

    const fieldSwitchCount = consent.navigationPatterns
      ? overlay
        ? Math.max(acc.fieldFocusHistory.length, overlay.fieldSwitchCount)
        : acc.fieldFocusHistory.length
      : 0;

    const tabSwitchCount = consent.sessionContext
      ? overlay
        ? Math.max(acc.tabSwitchCount, overlay.tabSwitchCount)
        : acc.tabSwitchCount
      : 0;

    return {
      avgFlightTimeMs: Math.max(0, avgFlightTimeMs),
      flightTimeVarianceMs: Math.max(0, flightTimeVarianceMs),
      avgHoldTimeMs: Math.max(0, avgHoldTimeMs),
      backspaceRatio,
      keystrokeCount: consent.typingDynamics ? acc.totalKeys + (overlay ? 18 : 0) : 0,
      pointerJitterIndex: Math.max(0, pointerJitterIndex),
      hesitationLoops,
      fieldSwitchCount,
      sessionDurationSec: Math.round((performance.now() - acc.sessionStartTs) / 1000),
      tabSwitchCount,
      activeUnknownCall: consent.sessionContext ? activeUnknownCall : false,
      newPayeeFlag: consent.sessionContext ? newPayeeFlag : false,
      amountInr: Math.max(0, Number.isFinite(amountInr) ? amountInr : 0),
      consent,
    };
  }, [activeScenario, activeUnknownCall, amountInr, consent, newPayeeFlag]);

  return {
    liveTick,
    onKeyDown,
    onKeyUp,
    onPointerMove,
    onFieldFocus,
    resetSensors,
    getSanitizedSnapshot,
  };
}
