import {
  ShieldProofSimulator,
  computeAdminCommitment,
  toBytes32,
  toHex,
} from '../src/simulator/shieldProofSimulator.mjs';

async function main() {
  const domainTag = 'SHIELDPROOF_TREASURY_V1';
  const operatorSecret = toBytes32('operator-secret-key-epoch-01');
  const auditSalt = toBytes32('audit-salt-2026-11-epoch-01');
  const auditorPubKey = toBytes32('auditor-pubkey-kpmg-zk-01');

  const sim = new ShieldProofSimulator({
    domainTag,
    secretKey: operatorSecret,
    reserves: 13_030_000n,
    liabilities: 10_000_000n,
    maxSingleExposure: 1_563_600n, // 12.0% of 13,030,000
    auditSalt,
  });

  await sim.deploy();
  await sim.initializeTreasury();

  await sim.attestSolvency({
    requiredRatioBps: 12000n, // 120.0%
    maxExposureBps: 2000n,    // 20.0%
    auditorPubKey,
  });

  const state = sim.getLedgerState();
  const receiptValid = await sim.verifyAuditorReceipt(state.auditorDisclosureHash);
  const forgedValid = await sim.verifyAuditorReceipt(toBytes32('forged-receipt-hash'));

  const nextSecret = toBytes32('operator-secret-key-epoch-02');
  const nextCommitment = computeAdminCommitment(domainTag, nextSecret);
  await sim.rotateOperator({
    newAdminCommitment: nextCommitment,
    newSecretKey: nextSecret,
  });

  const postRotateState = sim.getLedgerState();
  const serialized = sim.getSerializedLedgerText();
  const leaked = ['13030000', '10000000', '1563600'].some((v) => serialized.includes(v));

  console.log('ShieldProof Vault CLI — Real Compact Runtime Execution');
  console.log('Contract Address:', sim.contractAddress);
  console.log('Epoch:', postRotateState.epoch.toString(), 'Verified Epochs:', postRotateState.verifiedEpochs.toString());
  console.log('isSolvent:', postRotateState.isSolvent, 'policyCompliant:', postRotateState.policyCompliant);
  console.log('latestCommitment:', postRotateState.latestCommitment);
  console.log('auditorDisclosureHash:', postRotateState.auditorDisclosureHash);
  console.log('verifyAuditorReceipt(valid):', receiptValid, '| verifyAuditorReceipt(forged):', forgedValid);
  console.log('Rotated treasuryAdmin:', postRotateState.treasuryAdmin);
  console.log('Rotated commitment matches:', postRotateState.treasuryAdmin === toHex(nextCommitment));
  console.log('Zero-Leakage check (no raw balances in public ledger):', !leaked);

  if (!receiptValid || forgedValid || leaked || postRotateState.treasuryAdmin !== toHex(nextCommitment)) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
