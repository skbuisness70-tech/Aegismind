import type { ScenarioPreset } from '../types/aegis';

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'manual_live',
    name: 'Live Sensor Mode',
    shortLabel: 'Live Sensors',
    summary:
      'Pure browser telemetry. Type naturally or erratically in the form to observe real-time CRS scoring.',
    expectedTier: 'low',
    payeeName: 'Aarav Sharma',
    upiId: 'aarav.sharma@okhdfcbank',
    amountInr: '4500',
    remark: 'Monthly rent split',
    channel: 'UPI',
    activeUnknownCall: false,
    newPayeeFlag: false,
    telemetryOverlay: null,
  },
  {
    id: 'digital_arrest',
    name: 'Digital Arrest Scam',
    shortLabel: 'Digital Arrest',
    summary:
      'Impersonator claiming to be Cyber Police keeps victim on live video/audio call demanding urgent clearance transfer.',
    expectedTier: 'high',
    payeeName: 'RBI Verification Escrow',
    upiId: 'rbi.clearance.desk99@ybl',
    amountInr: '85000',
    remark: 'Case verification deposit urgent',
    channel: 'IMPS',
    activeUnknownCall: true,
    newPayeeFlag: true,
    telemetryOverlay: {
      avgFlightTimeMs: 325,
      flightTimeVarianceMs: 162,
      avgHoldTimeMs: 178,
      backspaceRatio: 0.34,
      pointerJitterIndex: 84,
      hesitationLoops: 7,
      fieldSwitchCount: 14,
      tabSwitchCount: 5,
    },
  },
  {
    id: 'sextortion_panic',
    name: 'Midnight Extortion Rush',
    shortLabel: 'Extortion Rush',
    summary:
      'High-pressure threat forcing rushed payment with severe typing tremor, repeated corrections, and frantic app switching.',
    expectedTier: 'high',
    payeeName: 'Vikram Media Solutions',
    upiId: 'vkm.fastpay2026@okaxis',
    amountInr: '42000',
    remark: 'Immediate settlement',
    channel: 'UPI',
    activeUnknownCall: true,
    newPayeeFlag: true,
    telemetryOverlay: {
      avgFlightTimeMs: 74,
      flightTimeVarianceMs: 145,
      avgHoldTimeMs: 165,
      backspaceRatio: 0.39,
      pointerJitterIndex: 91,
      hesitationLoops: 6,
      fieldSwitchCount: 16,
      tabSwitchCount: 6,
    },
  },
  {
    id: 'ceo_urgent_wire',
    name: 'Urgent Executive Wire',
    shortLabel: 'CEO Wire Pressure',
    summary:
      'Moderate-to-high workplace pressure: rushed invoice payment to an unfamiliar vendor with elevated hesitation.',
    expectedTier: 'medium',
    payeeName: 'Apex Logistics International',
    upiId: 'apex.urgent.wire@icici',
    amountInr: '28500',
    remark: 'CFO approved vendor advance',
    channel: 'NEFT',
    activeUnknownCall: false,
    newPayeeFlag: true,
    telemetryOverlay: {
      avgFlightTimeMs: 224,
      flightTimeVarianceMs: 92,
      avgHoldTimeMs: 126,
      backspaceRatio: 0.19,
      pointerJitterIndex: 56,
      hesitationLoops: 4,
      fieldSwitchCount: 9,
      tabSwitchCount: 2,
    },
  },
];

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function maskPayee(name: string, upiId: string): string {
  const cleanName = name.trim() || 'Unknown Payee';
  const parts = upiId.trim().split('@');
  if (parts.length === 2 && parts[0].length > 3) {
    const visible = parts[0].slice(0, 3);
    return `${cleanName} (${visible}***@${parts[1]})`;
  }
  return cleanName;
}
