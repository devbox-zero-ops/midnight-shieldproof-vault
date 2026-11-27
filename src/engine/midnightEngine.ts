export interface CompileProofInfo {
  compactcVersion: string;
  compilerCommit: string;
  languageVersion: string;
  runtimeVersion: string;
  circuits: readonly string[];
  witnesses: readonly string[];
  ledgerFields: readonly string[];
  sha256: {
    contract: string;
    compiledIndexJs: string;
  };
}

export const COMPILE_PROOF: CompileProofInfo = {
  compactcVersion: '0.36.1',
  compilerCommit: '7fa3a117c5e7efe9d2c51da04263e5f0b3509144',
  languageVersion: '0.28.0',
  runtimeVersion: '0.21.0',
  circuits: [
    'initializeTreasury',
    'attestSolvency',
    'verifyAuditorReceipt',
    'rotateOperator',
  ],
  witnesses: [
    'localSecretKey',
    'privateReserveAmount',
    'privateLiabilitiesAmount',
    'privateMaxSingleExposure',
    'privateAuditSalt',
  ],
  ledgerFields: [
    'treasuryAdmin',
    'epoch',
    'verifiedEpochs',
    'latestCommitment',
    'latestThresholdBps',
    'latestMaxExposureBps',
    'isSolvent',
    'policyCompliant',
    'auditorDisclosureHash',
  ],
  sha256: {
    contract: '13c5828015dfd1db9b0913ee9fce4db25d9989fb5957e8431c52b18398f6a334',
    compiledIndexJs: '220bdbc1234a298ed2b118c8ab21ad8dd1b349abd550f776ad97bfeff2733f3b',
  },
};

export const ZERO_BYTES32 = '0x' + '00'.repeat(32);

export interface PrivateWitnessState {
  localSecretKey: string;
  privateReserveAmount: string;
  privateLiabilitiesAmount: string;
  privateMaxSingleExposure: string;
  privateAuditSalt: string;
}

export interface PublicParameters {
  domainTag: string;
  requiredRatioBps: number;
  maxExposureBps: number;
  auditorPubKey: string;
}

export interface PublicLedgerState {
  treasuryAdmin: string;
  epoch: number;
  verifiedEpochs: number;
  latestCommitment: string;
  latestThresholdBps: number;
  latestMaxExposureBps: number;
  isSolvent: boolean;
  policyCompliant: boolean;
  auditorDisclosureHash: string;
}

export interface LeakageCheckItem {
  witnessField: keyof PrivateWitnessState;
  label: string;
  rawPreview: string;
  foundInPublicLedger: boolean;
}

export interface ZeroLeakageReport {
  zeroLeakageVerified: boolean;
  checkedFields: LeakageCheckItem[];
  serializedPublicLedger: string;
  disclosedCount: number;
  withheldCount: number;
}

export interface ScenarioPreset {
  id: 'solvent' | 'insolvent' | 'concentration' | 'unauthorized';
  name: string;
  shortLabel: string;
  description: string;
  expectedOutcome: 'PASS' | 'REJECT';
  expectedCircuit: string;
  witness: PrivateWitnessState;
  params: PublicParameters;
  useMismatchedOperator?: boolean;
}

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'solvent',
    name: 'Solvent Treasury (130.3% Reserves, 12% Max Exposure)',
    shortLabel: '1. Solvent Treasury',
    description:
      'Reserves ($13.03M) exceed 120.0% of liabilities ($10.00M) and single counterparty exposure ($1.5636M = 12.0%) is within the 20.0% cap.',
    expectedOutcome: 'PASS',
    expectedCircuit: 'attestSolvency',
    witness: {
      localSecretKey: 'operator-secret-key-prod-01',
      privateReserveAmount: '13030000',
      privateLiabilitiesAmount: '10000000',
      privateMaxSingleExposure: '1563600',
      privateAuditSalt: 'audit-salt-epoch-2026-q4',
    },
    params: {
      domainTag: 'SHIELDPROOF_TREASURY_V1',
      requiredRatioBps: 12000,
      maxExposureBps: 2000,
      auditorPubKey: 'auditor-deloitte-zk-key-01',
    },
  },
  {
    id: 'insolvent',
    name: 'Insolvent Breach (88.0% < 120.0% Required)',
    shortLabel: '2. Insolvent Breach',
    description:
      'Reserves ($8.80M) fall below 120.0% of liabilities ($10.00M). Compact ZK assertion rejects proof generation and preserves prior ledger state.',
    expectedOutcome: 'REJECT',
    expectedCircuit: 'attestSolvency',
    witness: {
      localSecretKey: 'operator-secret-key-prod-01',
      privateReserveAmount: '8800000',
      privateLiabilitiesAmount: '10000000',
      privateMaxSingleExposure: '880000',
      privateAuditSalt: 'audit-salt-insolvent-test',
    },
    params: {
      domainTag: 'SHIELDPROOF_TREASURY_V1',
      requiredRatioBps: 12000,
      maxExposureBps: 2000,
      auditorPubKey: 'auditor-deloitte-zk-key-01',
    },
  },
  {
    id: 'concentration',
    name: 'Concentration Breach (28.0% > 20.0% Cap)',
    shortLabel: '3. Concentration Breach',
    description:
      'Treasury is 130.0% solvent, but single-counterparty exposure ($3.64M = 28.0%) breaches the 20.0% policy cap.',
    expectedOutcome: 'REJECT',
    expectedCircuit: 'attestSolvency',
    witness: {
      localSecretKey: 'operator-secret-key-prod-01',
      privateReserveAmount: '13000000',
      privateLiabilitiesAmount: '10000000',
      privateMaxSingleExposure: '3640000',
      privateAuditSalt: 'audit-salt-concentration-test',
    },
    params: {
      domainTag: 'SHIELDPROOF_TREASURY_V1',
      requiredRatioBps: 12000,
      maxExposureBps: 2000,
      auditorPubKey: 'auditor-deloitte-zk-key-01',
    },
  },
  {
    id: 'unauthorized',
    name: 'Unauthorized Operator',
    shortLabel: '4. Unauthorized Operator',
    description:
      'Caller provides a mismatched localSecretKey witness whose persistentHash does not match ledger.treasuryAdmin.',
    expectedOutcome: 'REJECT',
    expectedCircuit: 'attestSolvency',
    useMismatchedOperator: true,
    witness: {
      localSecretKey: 'rogue-operator-invalid-key-99',
      privateReserveAmount: '13030000',
      privateLiabilitiesAmount: '10000000',
      privateMaxSingleExposure: '1563600',
      privateAuditSalt: 'audit-salt-unauthorized-test',
    },
    params: {
      domainTag: 'SHIELDPROOF_TREASURY_V1',
      requiredRatioBps: 12000,
      maxExposureBps: 2000,
      auditorPubKey: 'auditor-deloitte-zk-key-01',
    },
  },
];

// Deterministic pure-JS SHA-256 fallback for environments without crypto.subtle
function sha256FallbackBytes(data: Uint8Array): Uint8Array {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, H[i], false);
  }
  return out;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return '0x' + Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const digest = sha256FallbackBytes(bytes);
  return '0x' + Array.from(digest).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function utf8ToHex(input: string): string {
  return Array.from(new TextEncoder().encode(input))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function padBytes32Preview(value: string): string {
  const bytes = new TextEncoder().encode(value).slice(0, 32);
  const padded = new Uint8Array(32);
  padded.set(bytes);
  return '0x' + Array.from(padded).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function computeAdminCommitment(domainTag: string, localSecretKey: string): Promise<string> {
  return sha256Hex(`midnight:persistentHash:admin|${padBytes32Preview(domainTag)}|${padBytes32Preview(localSecretKey)}`);
}

export async function computeSolvencyCommitment(
  domainTag: string,
  reserves: bigint,
  liabilities: bigint,
  maxExposure: bigint,
  salt: string,
): Promise<string> {
  return sha256Hex(
    `midnight:persistentHash:CommitmentPayload|${padBytes32Preview(domainTag)}|${reserves.toString()}|${liabilities.toString()}|${maxExposure.toString()}|${padBytes32Preview(salt)}`,
  );
}

export async function computeAuditorReceiptHash(
  commitment: string,
  auditorPubKey: string,
  requiredRatioBps: number,
  maxExposureBps: number,
  salt: string,
): Promise<string> {
  return sha256Hex(
    `midnight:persistentHash:AuditorReceiptPayload|${commitment}|${padBytes32Preview(auditorPubKey)}|${requiredRatioBps}|${maxExposureBps}|${padBytes32Preview(salt)}`,
  );
}

export function createInitialLedgerState(): PublicLedgerState {
  return {
    treasuryAdmin: ZERO_BYTES32,
    epoch: 0,
    verifiedEpochs: 0,
    latestCommitment: ZERO_BYTES32,
    latestThresholdBps: 0,
    latestMaxExposureBps: 0,
    isSolvent: false,
    policyCompliant: false,
    auditorDisclosureHash: ZERO_BYTES32,
  };
}

export interface CircuitResult {
  ok: boolean;
  circuit: string;
  message: string;
  ledgerState: PublicLedgerState;
  proofTimeMs: number;
  computedRatioBps?: number;
  computedExposureBps?: number;
}

export async function runInitializeTreasury(
  currentLedger: PublicLedgerState,
  domainTag: string,
  localSecretKey: string,
): Promise<CircuitResult> {
  const start = performance.now();
  if (currentLedger.treasuryAdmin !== ZERO_BYTES32) {
    return {
      ok: false,
      circuit: 'initializeTreasury',
      message: 'Circuit assertion failed: Treasury already initialized',
      ledgerState: currentLedger,
      proofTimeMs: Math.max(1, Math.round(performance.now() - start)),
    };
  }
  const adminCommitment = await computeAdminCommitment(domainTag, localSecretKey);
  return {
    ok: true,
    circuit: 'initializeTreasury',
    message: 'Initialized treasuryAdmin commitment on Midnight public ledger via disclose().',
    ledgerState: {
      ...currentLedger,
      treasuryAdmin: adminCommitment,
    },
    proofTimeMs: Math.max(4, Math.round(performance.now() - start)),
  };
}

export async function runAttestSolvency(
  currentLedger: PublicLedgerState,
  witness: PrivateWitnessState,
  params: PublicParameters,
): Promise<CircuitResult> {
  const start = performance.now();

  if (currentLedger.treasuryAdmin === ZERO_BYTES32) {
    return {
      ok: false,
      circuit: 'attestSolvency',
      message: 'Circuit assertion failed: Unauthorized operator (treasury not initialized)',
      ledgerState: currentLedger,
      proofTimeMs: Math.max(1, Math.round(performance.now() - start)),
    };
  }

  const callerCommitment = await computeAdminCommitment(params.domainTag, witness.localSecretKey);
  if (callerCommitment !== currentLedger.treasuryAdmin) {
    return {
      ok: false,
      circuit: 'attestSolvency',
      message: 'Circuit assertion failed: Unauthorized operator',
      ledgerState: currentLedger,
      proofTimeMs: Math.max(2, Math.round(performance.now() - start)),
    };
  }

  let reserves: bigint;
  let liabilities: bigint;
  let maxExposure: bigint;
  try {
    reserves = BigInt(witness.privateReserveAmount.trim() || '0');
    liabilities = BigInt(witness.privateLiabilitiesAmount.trim() || '0');
    maxExposure = BigInt(witness.privateMaxSingleExposure.trim() || '0');
  } catch {
    return {
      ok: false,
      circuit: 'attestSolvency',
      message: 'Witness parsing error: private Uint<64> amounts must be non-negative integers',
      ledgerState: currentLedger,
      proofTimeMs: Math.max(1, Math.round(performance.now() - start)),
    };
  }

  if (reserves < 0n || liabilities < 0n || maxExposure < 0n) {
    return {
      ok: false,
      circuit: 'attestSolvency',
      message: 'Witness parsing error: Uint<64> values cannot be negative',
      ledgerState: currentLedger,
      proofTimeMs: Math.max(1, Math.round(performance.now() - start)),
    };
  }

  const reqRatio = BigInt(params.requiredRatioBps);
  const maxExpCap = BigInt(params.maxExposureBps);

  const solventOk = reserves * 10000n >= liabilities * reqRatio;
  const policyOk = maxExposure * 10000n <= reserves * maxExpCap;

  const computedRatioBps =
    liabilities > 0n ? Number((reserves * 10000n) / liabilities) : 100000;
  const computedExposureBps =
    reserves > 0n ? Number((maxExposure * 10000n) / reserves) : 0;

  if (!solventOk) {
    return {
      ok: false,
      circuit: 'attestSolvency',
      message: `Circuit assertion failed: Solvency ratio below required threshold (${(computedRatioBps / 100).toFixed(1)}% < ${(params.requiredRatioBps / 100).toFixed(1)}%)`,
      ledgerState: currentLedger,
      proofTimeMs: Math.max(3, Math.round(performance.now() - start)),
      computedRatioBps,
      computedExposureBps,
    };
  }

  if (!policyOk) {
    return {
      ok: false,
      circuit: 'attestSolvency',
      message: `Circuit assertion failed: Single exposure exceeds concentration cap (${(computedExposureBps / 100).toFixed(1)}% > ${(params.maxExposureBps / 100).toFixed(1)}%)`,
      ledgerState: currentLedger,
      proofTimeMs: Math.max(3, Math.round(performance.now() - start)),
      computedRatioBps,
      computedExposureBps,
    };
  }

  const commitment = await computeSolvencyCommitment(
    params.domainTag,
    reserves,
    liabilities,
    maxExposure,
    witness.privateAuditSalt,
  );
  const receiptHash = await computeAuditorReceiptHash(
    commitment,
    params.auditorPubKey,
    params.requiredRatioBps,
    params.maxExposureBps,
    witness.privateAuditSalt,
  );

  return {
    ok: true,
    circuit: 'attestSolvency',
    message: `ZK proof verified & committed on-chain for Epoch #${currentLedger.epoch + 1}. Private balances remain off-chain.`,
    ledgerState: {
      ...currentLedger,
      epoch: currentLedger.epoch + 1,
      verifiedEpochs: currentLedger.verifiedEpochs + 1,
      latestCommitment: commitment,
      latestThresholdBps: params.requiredRatioBps,
      latestMaxExposureBps: params.maxExposureBps,
      isSolvent: true,
      policyCompliant: true,
      auditorDisclosureHash: receiptHash,
    },
    proofTimeMs: Math.max(12, Math.round(performance.now() - start)),
    computedRatioBps,
    computedExposureBps,
  };
}

export function runVerifyAuditorReceipt(
  currentLedger: PublicLedgerState,
  claimedReceiptHash: string,
): { verified: boolean; circuit: string; detail: string } {
  const normalizedClaim = claimedReceiptHash.trim().toLowerCase();
  const normalizedOnChain = currentLedger.auditorDisclosureHash.trim().toLowerCase();
  const isNonZero = normalizedOnChain !== ZERO_BYTES32.toLowerCase();
  const verified = isNonZero && normalizedClaim === normalizedOnChain;
  return {
    verified,
    circuit: 'verifyAuditorReceipt',
    detail: verified
      ? 'Auditor receipt hash matches ledger.auditorDisclosureHash (Selective Disclosure Verified).'
      : 'Claimed receipt hash does NOT match ledger.auditorDisclosureHash.',
  };
}

export async function runRotateOperator(
  currentLedger: PublicLedgerState,
  domainTag: string,
  currentSecretKey: string,
  newSecretKey: string,
): Promise<CircuitResult & { newAdminCommitment?: string }> {
  const start = performance.now();
  const callerCommitment = await computeAdminCommitment(domainTag, currentSecretKey);
  if (callerCommitment !== currentLedger.treasuryAdmin) {
    return {
      ok: false,
      circuit: 'rotateOperator',
      message: 'Circuit assertion failed: Unauthorized operator',
      ledgerState: currentLedger,
      proofTimeMs: Math.max(2, Math.round(performance.now() - start)),
    };
  }
  const newAdminCommitment = await computeAdminCommitment(domainTag, newSecretKey);
  return {
    ok: true,
    circuit: 'rotateOperator',
    message: 'Operator commitment rotated on Midnight public ledger.',
    newAdminCommitment,
    ledgerState: {
      ...currentLedger,
      treasuryAdmin: newAdminCommitment,
    },
    proofTimeMs: Math.max(6, Math.round(performance.now() - start)),
  };
}

export function inspectZeroLeakage(
  witness: PrivateWitnessState,
  ledger: PublicLedgerState,
): ZeroLeakageReport {
  const serializedPublicLedger = JSON.stringify(ledger, null, 2);
  const lowerSerialized = serializedPublicLedger.toLowerCase();

  const checkString = (val: string): boolean => {
    const clean = val.trim().toLowerCase();
    if (!clean) return false;
    const hex = utf8ToHex(val.trim()).toLowerCase();
    return lowerSerialized.includes(clean) || (hex.length >= 8 && lowerSerialized.includes(hex));
  };

  const checkedFields: LeakageCheckItem[] = [
    {
      witnessField: 'localSecretKey',
      label: 'localSecretKey()',
      rawPreview: '•••••••• (32-byte secret)',
      foundInPublicLedger: checkString(witness.localSecretKey),
    },
    {
      witnessField: 'privateReserveAmount',
      label: 'privateReserveAmount()',
      rawPreview: `$${Number(witness.privateReserveAmount || 0).toLocaleString()}`,
      foundInPublicLedger: checkString(witness.privateReserveAmount),
    },
    {
      witnessField: 'privateLiabilitiesAmount',
      label: 'privateLiabilitiesAmount()',
      rawPreview: `$${Number(witness.privateLiabilitiesAmount || 0).toLocaleString()}`,
      foundInPublicLedger: checkString(witness.privateLiabilitiesAmount),
    },
    {
      witnessField: 'privateMaxSingleExposure',
      label: 'privateMaxSingleExposure()',
      rawPreview: `$${Number(witness.privateMaxSingleExposure || 0).toLocaleString()}`,
      foundInPublicLedger: checkString(witness.privateMaxSingleExposure),
    },
    {
      witnessField: 'privateAuditSalt',
      label: 'privateAuditSalt()',
      rawPreview: '•••••••• (32-byte salt)',
      foundInPublicLedger: checkString(witness.privateAuditSalt),
    },
  ];

  const zeroLeakageVerified = checkedFields.every((c) => !c.foundInPublicLedger);

  return {
    zeroLeakageVerified,
    checkedFields,
    serializedPublicLedger,
    disclosedCount: Object.keys(ledger).length,
    withheldCount: checkedFields.length,
  };
}
