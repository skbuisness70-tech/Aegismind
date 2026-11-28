import type { BehavioralBaseline, VaultRecord } from '../types/aegis';

const VAULT_STORAGE_KEY = 'aegismind_encrypted_baseline_v1';
const KEY_STORAGE_KEY = 'aegismind_aes256_jwk_v1';

export const DEFAULT_BASELINE: BehavioralBaseline = {
  profileId: 'usr-baseline-01',
  calibratedAt: new Date().toISOString(),
  source: 'precalibrated',
  avgFlightTimeMs: 148,
  flightTimeVarianceMs: 36,
  avgHoldTimeMs: 92,
  normalBackspaceRatio: 0.06,
  normalFieldSwitchRate: 4,
  typicalTransferLimitInr: 15000,
  sampleCount: 42,
};

function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function computeKeyFingerprint(key: CryptoKey): Promise<string> {
  const exported = await window.crypto.subtle.exportKey('raw', key);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', exported);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256:${hashHex.slice(0, 24)}`;
}

async function generateAes256Key(): Promise<CryptoKey> {
  return window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

async function getOrCreateAesKey(): Promise<{ key: CryptoKey; fingerprint: string }> {
  const savedJwk = localStorage.getItem(KEY_STORAGE_KEY);
  if (savedJwk) {
    try {
      const parsed = JSON.parse(savedJwk) as JsonWebKey;
      const key = await window.crypto.subtle.importKey(
        'jwk',
        parsed,
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt', 'decrypt']
      );
      const fingerprint = await computeKeyFingerprint(key);
      return { key, fingerprint };
    } catch {
      localStorage.removeItem(KEY_STORAGE_KEY);
    }
  }

  const key = await generateAes256Key();
  const jwk = await window.crypto.subtle.exportKey('jwk', key);
  localStorage.setItem(KEY_STORAGE_KEY, JSON.stringify(jwk));
  const fingerprint = await computeKeyFingerprint(key);
  return { key, fingerprint };
}

export async function encryptAndStoreBaseline(
  baseline: BehavioralBaseline,
  rotationCountOverride?: number
): Promise<VaultRecord> {
  const { key, fingerprint } = await getOrCreateAesKey();
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(baseline));

  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  const existingRaw = localStorage.getItem(VAULT_STORAGE_KEY);
  let prevRotations = 0;
  if (existingRaw) {
    try {
      const parsed = JSON.parse(existingRaw) as VaultRecord;
      prevRotations = parsed.rotationCount ?? 0;
    } catch {
      prevRotations = 0;
    }
  }

  const record: VaultRecord = {
    algorithm: 'AES-GCM',
    keyLengthBits: 256,
    ivBase64: bufferToBase64(iv),
    ciphertextBase64: bufferToBase64(cipherBuffer),
    keyFingerprint: fingerprint,
    updatedAt: new Date().toISOString(),
    rotationCount:
      typeof rotationCountOverride === 'number' ? rotationCountOverride : prevRotations,
    byteLength: cipherBuffer.byteLength,
  };

  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(record));
  return record;
}

export async function loadEncryptedBaseline(): Promise<{
  baseline: BehavioralBaseline;
  vault: VaultRecord;
}> {
  const rawVault = localStorage.getItem(VAULT_STORAGE_KEY);
  if (!rawVault) {
    const vault = await encryptAndStoreBaseline(DEFAULT_BASELINE, 0);
    return { baseline: DEFAULT_BASELINE, vault };
  }

  try {
    const vault = JSON.parse(rawVault) as VaultRecord;
    const { key } = await getOrCreateAesKey();
    const iv = base64ToUint8Array(vault.ivBase64);
    const ciphertext = base64ToUint8Array(vault.ciphertextBase64);
    const decrypted = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    const baseline = JSON.parse(new TextDecoder().decode(decrypted)) as BehavioralBaseline;
    return { baseline, vault };
  } catch {
    const vault = await encryptAndStoreBaseline(DEFAULT_BASELINE, 0);
    return { baseline: DEFAULT_BASELINE, vault };
  }
}

export async function rotateVaultKey(
  currentBaseline: BehavioralBaseline,
  currentRotationCount: number
): Promise<VaultRecord> {
  const newKey = await generateAes256Key();
  const jwk = await window.crypto.subtle.exportKey('jwk', newKey);
  localStorage.setItem(KEY_STORAGE_KEY, JSON.stringify(jwk));
  return encryptAndStoreBaseline(currentBaseline, currentRotationCount + 1);
}

export function shredEncryptedVault(): void {
  // Overwrite slots before removal for clean cryptographic erasure semantics
  localStorage.setItem(VAULT_STORAGE_KEY, '0'.repeat(128));
  localStorage.setItem(KEY_STORAGE_KEY, '0'.repeat(128));
  localStorage.removeItem(VAULT_STORAGE_KEY);
  localStorage.removeItem(KEY_STORAGE_KEY);
}
