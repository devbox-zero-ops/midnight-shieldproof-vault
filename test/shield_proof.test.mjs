import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ShieldProofSimulator,
  computeAdminCommitment,
  toBytes32,
  toHex,
} from '../src/simulator/shieldProofSimulator.mjs';

const DOMAIN_TAG = 'SHIELDPROOF_TREASURY_V1';
const OPERATOR_SECRET = toBytes32('operator-secret-key-test-01');
const AUDIT_SALT = toBytes32('audit-salt-test-01');
const AUDITOR_PUBKEY = toBytes32('auditor-pubkey-test-01');

async function createInitializedSimulator(overrides = {}) {
  const sim = new ShieldProofSimulator({
    domainTag: DOMAIN_TAG,
    secretKey: OPERATOR_SECRET,
    reserves: 13_030_000n,
    liabilities: 10_000_000n,
    maxSingleExposure: 1_563_600n,
    auditSalt: AUDIT_SALT,
    ...overrides,
  });
  await sim.deploy();
  await sim.initializeTreasury();
  return sim;
}

test('1. Treasury initialization sets treasuryAdmin commitment and prevents re-initialization', async () => {
  const sim = await createInitializedSimulator();
  const state = sim.getLedgerState();
  const expectedAdmin = toHex(computeAdminCommitment(DOMAIN_TAG, OPERATOR_SECRET));

  assert.equal(state.treasuryAdmin, expectedAdmin);
  assert.equal(state.epoch, 0n);
  assert.equal(state.verifiedEpochs, 0n);
  assert.equal(state.isSolvent, false);

  await assert.rejects(
    () => sim.initializeTreasury(),
    /Treasury already initialized/,
  );
});

test('2. Valid solvent attestation (130.3% reserves, 12% exposure) passes with Zero-Leakage', async () => {
  const sim = await createInitializedSimulator({
    reserves: 13_030_000n,
    liabilities: 10_000_000n,
    maxSingleExposure: 1_563_600n, // 12.0% of 13,030,000
  });

  await sim.attestSolvency({
    requiredRatioBps: 12000n, // 120.0%
    maxExposureBps: 2000n,    // 20.0%
    auditorPubKey: AUDITOR_PUBKEY,
  });

  const state = sim.getLedgerState();
  assert.equal(state.epoch, 1n);
  assert.equal(state.verifiedEpochs, 1n);
  assert.equal(state.isSolvent, true);
  assert.equal(state.policyCompliant, true);
  assert.equal(state.latestThresholdBps, 12000n);
  assert.equal(state.latestMaxExposureBps, 2000n);
  assert.notEqual(state.latestCommitment, '0x' + '00'.repeat(32));
  assert.notEqual(state.auditorDisclosureHash, '0x' + '00'.repeat(32));

  // Zero-Leakage assertion: private integers, secret key, and salt must NOT appear in serialized ledger
  const serialized = sim.getSerializedLedgerText().toLowerCase();
  for (const sensitive of [
    '13030000',
    '10000000',
    '1563600',
    Buffer.from(OPERATOR_SECRET).toString('hex').toLowerCase(),
    Buffer.from(AUDIT_SALT).toString('hex').toLowerCase(),
  ]) {
    assert.equal(
      serialized.includes(sensitive),
      false,
      `Public ledger leaked sensitive value: ${sensitive}`,
    );
  }
});

test('3. Insolvent breach (88.0% < 120.0% required) is rejected', async () => {
  const sim = await createInitializedSimulator({
    reserves: 8_800_000n,
    liabilities: 10_000_000n,
    maxSingleExposure: 880_000n,
  });

  await assert.rejects(
    () =>
      sim.attestSolvency({
        requiredRatioBps: 12000n,
        maxExposureBps: 2000n,
        auditorPubKey: AUDITOR_PUBKEY,
      }),
    /Solvency ratio below required threshold/,
  );

  const state = sim.getLedgerState();
  assert.equal(state.epoch, 0n);
  assert.equal(state.verifiedEpochs, 0n);
});

test('4. Concentration cap breach (28.0% > 20.0% cap) is rejected', async () => {
  const sim = await createInitializedSimulator({
    reserves: 13_000_000n,
    liabilities: 10_000_000n,
    maxSingleExposure: 3_640_000n, // 28.0% of 13,000,000
  });

  await assert.rejects(
    () =>
      sim.attestSolvency({
        requiredRatioBps: 12000n,
        maxExposureBps: 2000n,
        auditorPubKey: AUDITOR_PUBKEY,
      }),
    /Single exposure exceeds concentration cap/,
  );

  const state = sim.getLedgerState();
  assert.equal(state.epoch, 0n);
});

test('5. Unauthorized operator is rejected on attestSolvency and rotateOperator', async () => {
  const sim = await createInitializedSimulator();
  const attackerSecret = toBytes32('attacker-wrong-secret-key');

  await assert.rejects(
    () =>
      sim.attestSolvency({
        requiredRatioBps: 12000n,
        maxExposureBps: 2000n,
        auditorPubKey: AUDITOR_PUBKEY,
        privateOverrides: { secretKey: attackerSecret },
      }),
    /Unauthorized operator/,
  );

  const attackerCommitment = computeAdminCommitment(DOMAIN_TAG, attackerSecret);
  await assert.rejects(
    () =>
      sim.rotateOperator({
        newAdminCommitment: attackerCommitment,
        privateOverrides: { secretKey: attackerSecret },
      }),
    /Unauthorized operator/,
  );
});

test('6. Auditor selective-disclosure receipt verification & operator rotation succeed', async () => {
  const sim = await createInitializedSimulator();
  await sim.attestSolvency({
    requiredRatioBps: 12000n,
    maxExposureBps: 2000n,
    auditorPubKey: AUDITOR_PUBKEY,
  });

  const state = sim.getLedgerState();
  const validMatch = await sim.verifyAuditorReceipt(state.auditorDisclosureHash);
  const invalidMatch = await sim.verifyAuditorReceipt(toBytes32('wrong-auditor-receipt'));
  assert.equal(validMatch, true);
  assert.equal(invalidMatch, false);

  const nextSecret = toBytes32('operator-secret-key-test-02');
  const nextCommitment = computeAdminCommitment(DOMAIN_TAG, nextSecret);
  await sim.rotateOperator({
    newAdminCommitment: nextCommitment,
    newSecretKey: nextSecret,
  });

  const rotatedState = sim.getLedgerState();
  assert.equal(rotatedState.treasuryAdmin, toHex(nextCommitment));

  // New operator can attest epoch 2
  await sim.attestSolvency({
    requiredRatioBps: 12500n,
    maxExposureBps: 1800n,
    auditorPubKey: AUDITOR_PUBKEY,
  });
  const epoch2State = sim.getLedgerState();
  assert.equal(epoch2State.epoch, 2n);
  assert.equal(epoch2State.verifiedEpochs, 2n);
  assert.equal(epoch2State.latestThresholdBps, 12500n);
});
