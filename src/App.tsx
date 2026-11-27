import { useEffect, useMemo, useState } from 'react';
import {
  COMPILE_PROOF,
  PrivateWitnessState,
  PublicLedgerState,
  PublicParameters,
  SCENARIO_PRESETS,
  ScenarioPreset,
  ZERO_BYTES32,
  createInitialLedgerState,
  inspectZeroLeakage,
  runAttestSolvency,
  runInitializeTreasury,
  runRotateOperator,
  runVerifyAuditorReceipt,
} from './engine/midnightEngine';

export default function App() {
  const [activePresetId, setActivePresetId] = useState<ScenarioPreset['id']>('solvent');
  const [witness, setWitness] = useState<PrivateWitnessState>(SCENARIO_PRESETS[0].witness);
  const [params, setParams] = useState<PublicParameters>(SCENARIO_PRESETS[0].params);
  const [ledger, setLedger] = useState<PublicLedgerState>(createInitialLedgerState);

  const [statusOk, setStatusOk] = useState<boolean>(true);
  const [statusText, setStatusText] = useState<string>(
    'Initializing Midnight dual-ledger runtime...',
  );
  const [lastCircuit, setLastCircuit] = useState<string>('initializeTreasury');
  const [proofTimeMs, setProofTimeMs] = useState<number>(0);

  // Auditor Receipt Verifier
  const [receiptInput, setReceiptInput] = useState<string>('');
  const [receiptResult, setReceiptResult] = useState<{
    verified: boolean;
    detail: string;
  } | null>(null);

  // Operator Key Rotation
  const [newOperatorSecret, setNewOperatorSecret] = useState<string>('operator-secret-key-prod-02');
  const [rotationResult, setRotationResult] = useState<string>('');

  // Lace Midnight Wallet / Preprod connection simulation
  const [walletStatus, setWalletStatus] = useState<'disconnected' | 'connected'>('disconnected');
  const [walletAddress, setWalletAddress] = useState<string>('');

  // Initialize & run preset 1 on initial mount
  useEffect(() => {
    void applyPreset(SCENARIO_PRESETS[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function applyPreset(preset: ScenarioPreset) {
    setActivePresetId(preset.id);
    setWitness(preset.witness);
    setParams(preset.params);
    setReceiptResult(null);
    setRotationResult('');

    const initSecret = preset.useMismatchedOperator
      ? SCENARIO_PRESETS[0].witness.localSecretKey
      : preset.witness.localSecretKey;

    const fresh = createInitialLedgerState();
    const initRes = await runInitializeTreasury(fresh, preset.params.domainTag, initSecret);
    const attestRes = await runAttestSolvency(initRes.ledgerState, preset.witness, preset.params);

    setLedger(attestRes.ledgerState);
    setStatusOk(attestRes.ok);
    setStatusText(attestRes.message);
    setLastCircuit(attestRes.circuit);
    setProofTimeMs(attestRes.proofTimeMs);
    setReceiptInput(attestRes.ledgerState.auditorDisclosureHash);
  }

  async function handleInitializeOnly() {
    const res = await runInitializeTreasury(ledger, params.domainTag, witness.localSecretKey);
    setLedger(res.ledgerState);
    setStatusOk(res.ok);
    setStatusText(res.message);
    setLastCircuit(res.circuit);
    setProofTimeMs(res.proofTimeMs);
  }

  async function handleAttestSolvency() {
    const res = await runAttestSolvency(ledger, witness, params);
    setLedger(res.ledgerState);
    setStatusOk(res.ok);
    setStatusText(res.message);
    setLastCircuit(res.circuit);
    setProofTimeMs(res.proofTimeMs);
    if (res.ok) {
      setReceiptInput(res.ledgerState.auditorDisclosureHash);
      setReceiptResult(null);
    }
  }

  function handleResetLedger() {
    const fresh = createInitialLedgerState();
    setLedger(fresh);
    setStatusOk(true);
    setStatusText('Public ledger reset to genesis state. Call initializeTreasury(domainTag) to begin.');
    setLastCircuit('reset');
    setProofTimeMs(0);
    setReceiptInput(ZERO_BYTES32);
    setReceiptResult(null);
    setRotationResult('');
  }

  function handleVerifyReceipt() {
    const res = runVerifyAuditorReceipt(ledger, receiptInput);
    setReceiptResult({ verified: res.verified, detail: res.detail });
    setLastCircuit(res.circuit);
  }

  async function handleRotateOperator() {
    if (!newOperatorSecret.trim()) {
      setRotationResult('Enter a non-empty new operator secret key.');
      return;
    }
    const res = await runRotateOperator(
      ledger,
      params.domainTag,
      witness.localSecretKey,
      newOperatorSecret.trim(),
    );
    setLedger(res.ledgerState);
    setStatusOk(res.ok);
    setStatusText(res.message);
    setLastCircuit(res.circuit);
    setProofTimeMs(res.proofTimeMs);
    if (res.ok) {
      setWitness((prev) => ({ ...prev, localSecretKey: newOperatorSecret.trim() }));
      setRotationResult(
        `Rotated treasuryAdmin to ${res.newAdminCommitment?.slice(0, 18)}... (localSecretKey updated).`,
      );
    } else {
      setRotationResult(res.message);
    }
  }

  function handleConnectLace() {
    if (walletStatus === 'connected') {
      setWalletStatus('disconnected');
      setWalletAddress('');
      return;
    }
    setWalletStatus('connected');
    setWalletAddress('mn_shield-addr_preprod1q9x7v...4k8m2z');
  }

  const liveRatios = useMemo(() => {
    try {
      const r = BigInt(witness.privateReserveAmount || '0');
      const l = BigInt(witness.privateLiabilitiesAmount || '0');
      const e = BigInt(witness.privateMaxSingleExposure || '0');
      const solvencyPct = l > 0n ? Number((r * 10000n) / l) / 100 : 0;
      const exposurePct = r > 0n ? Number((e * 10000n) / r) / 100 : 0;
      const reqPct = params.requiredRatioBps / 100;
      const capPct = params.maxExposureBps / 100;
      return {
        solvencyPct: solvencyPct.toFixed(1),
        exposurePct: exposurePct.toFixed(1),
        solvencyPass: r * 10000n >= l * BigInt(params.requiredRatioBps),
        exposurePass: e * 10000n <= r * BigInt(params.maxExposureBps),
        reqPct: reqPct.toFixed(1),
        capPct: capPct.toFixed(1),
      };
    } catch {
      return {
        solvencyPct: '0.0',
        exposurePct: '0.0',
        solvencyPass: false,
        exposurePass: false,
        reqPct: (params.requiredRatioBps / 100).toFixed(1),
        capPct: (params.maxExposureBps / 100).toFixed(1),
      };
    }
  }, [witness, params]);

  const leakageReport = useMemo(() => inspectZeroLeakage(witness, ledger), [witness, ledger]);

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark">SP</div>
          <div>
            <h1 className="brand-title">ShieldProof Vault</h1>
            <p className="brand-subtitle">
              Confidential Treasury Solvency &amp; Selective Disclosure on Midnight
            </p>
          </div>
        </div>
        <div className="header-actions">
          <span className="badge badge-indigo">
            Midnight Compact v{COMPILE_PROOF.languageVersion} / compactc {COMPILE_PROOF.compactcVersion}
          </span>
          <span className="badge badge-emerald">Apache-2.0</span>
          <a className="pitch-link" href="./pitch-deck.html">
            View 8-Slide Pitch Deck &rarr;
          </a>
        </div>
      </header>

      {/* Scenario Presets */}
      <section className="section-card">
        <div className="section-header">
          <div>
            <h2 className="section-title">Interactive Verification Scenarios</h2>
            <p className="section-desc">
              Select a treasury scenario to execute <code>initializeTreasury()</code> +{' '}
              <code>attestSolvency()</code> across the Private Witness &amp; Public Ledger boundary.
            </p>
          </div>
          <div className="btn-row">
            <button type="button" className="btn" onClick={handleInitializeOnly}>
              initializeTreasury()
            </button>
            <button type="button" className="btn btn-primary" onClick={handleAttestSolvency}>
              Run attestSolvency() ZK Proof
            </button>
            <button type="button" className="btn" onClick={handleResetLedger}>
              Reset Ledger
            </button>
          </div>
        </div>

        <div className="preset-grid">
          {SCENARIO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`preset-btn ${activePresetId === preset.id ? 'active' : ''}`}
              onClick={() => void applyPreset(preset)}
            >
              <div className="preset-top">
                <span className="preset-label">{preset.shortLabel}</span>
                <span className={`preset-tag ${preset.expectedOutcome === 'PASS' ? 'pass' : 'reject'}`}>
                  {preset.expectedOutcome}
                </span>
              </div>
              <div className="preset-sub">{preset.description}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Execution Status Banner */}
      <div className={`status-banner ${statusOk ? 'ok' : 'err'}`}>
        <div className="status-main">
          <span className={`badge ${statusOk ? 'badge-emerald' : 'badge-rose'}`}>
            {statusOk ? 'PROOF ACCEPTED' : 'ZK ASSERTION REJECTED'}
          </span>
          <span>{statusText}</span>
        </div>
        <div className="status-meta">
          circuit={lastCircuit} | time={proofTimeMs}ms | epoch={ledger.epoch} | verifiedEpochs=
          {ledger.verifiedEpochs}
        </div>
      </div>

      {/* Split-Screen Dual-Ledger */}
      <div className="dual-grid">
        {/* Left: Private Witness State */}
        <section className="ledger-panel private">
          <div className="panel-title-row">
            <h2 className="panel-title">Private Witness State (Off-Chain Local)</h2>
            <span className="badge badge-indigo">5 Private Witnesses &bull; Never On-Chain</span>
          </div>

          <div className="metrics-strip">
            <div className="metric-box">
              <div className="metric-label">Solvency Ratio</div>
              <div
                className="metric-value"
                style={{ color: liveRatios.solvencyPass ? '#10b981' : '#f43f5e' }}
              >
                {liveRatios.solvencyPct}%
              </div>
              <div className="metric-label">Req &ge; {liveRatios.reqPct}%</div>
            </div>
            <div className="metric-box">
              <div className="metric-label">Max Single Exposure</div>
              <div
                className="metric-value"
                style={{ color: liveRatios.exposurePass ? '#10b981' : '#f43f5e' }}
              >
                {liveRatios.exposurePct}%
              </div>
              <div className="metric-label">Cap &le; {liveRatios.capPct}%</div>
            </div>
            <div className="metric-box">
              <div className="metric-label">Domain Tag</div>
              <div className="metric-value" style={{ fontSize: '0.82rem' }}>
                {params.domainTag}
              </div>
              <div className="metric-label">Bytes&lt;32&gt;</div>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>privateReserveAmount() : Uint&lt;64&gt;</label>
              <input
                value={witness.privateReserveAmount}
                onChange={(e) =>
                  setWitness((prev) => ({ ...prev, privateReserveAmount: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label>privateLiabilitiesAmount() : Uint&lt;64&gt;</label>
              <input
                value={witness.privateLiabilitiesAmount}
                onChange={(e) =>
                  setWitness((prev) => ({ ...prev, privateLiabilitiesAmount: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label>privateMaxSingleExposure() : Uint&lt;64&gt;</label>
              <input
                value={witness.privateMaxSingleExposure}
                onChange={(e) =>
                  setWitness((prev) => ({ ...prev, privateMaxSingleExposure: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label>requiredRatioBps (Public Policy)</label>
              <input
                type="number"
                value={params.requiredRatioBps}
                onChange={(e) =>
                  setParams((prev) => ({
                    ...prev,
                    requiredRatioBps: Number(e.target.value || 0),
                  }))
                }
              />
            </div>
            <div className="field">
              <label>maxExposureBps (Public Policy)</label>
              <input
                type="number"
                value={params.maxExposureBps}
                onChange={(e) =>
                  setParams((prev) => ({
                    ...prev,
                    maxExposureBps: Number(e.target.value || 0),
                  }))
                }
              />
            </div>
            <div className="field">
              <label>auditorPubKey (Public Param)</label>
              <input
                value={params.auditorPubKey}
                onChange={(e) =>
                  setParams((prev) => ({ ...prev, auditorPubKey: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label>localSecretKey() : Bytes&lt;32&gt;</label>
              <input
                value={witness.localSecretKey}
                onChange={(e) =>
                  setWitness((prev) => ({ ...prev, localSecretKey: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label>privateAuditSalt() : Bytes&lt;32&gt;</label>
              <input
                value={witness.privateAuditSalt}
                onChange={(e) =>
                  setWitness((prev) => ({ ...prev, privateAuditSalt: e.target.value }))
                }
              />
            </div>
          </div>
        </section>

        {/* Right: Midnight Public Ledger State */}
        <section className="ledger-panel public">
          <div className="panel-title-row">
            <h2 className="panel-title">
              Midnight Public Ledger State (Selectively Disclosed via <code>disclose()</code>)
            </h2>
            <span className="badge badge-emerald">9 On-Chain Fields</span>
          </div>

          <div className="metrics-strip">
            <div className="metric-box">
              <div className="metric-label">isSolvent</div>
              <div
                className="metric-value"
                style={{ color: ledger.isSolvent ? '#10b981' : '#f43f5e' }}
              >
                {String(ledger.isSolvent)}
              </div>
            </div>
            <div className="metric-box">
              <div className="metric-label">policyCompliant</div>
              <div
                className="metric-value"
                style={{ color: ledger.policyCompliant ? '#10b981' : '#f43f5e' }}
              >
                {String(ledger.policyCompliant)}
              </div>
            </div>
            <div className="metric-box">
              <div className="metric-label">verifiedEpochs</div>
              <div className="metric-value">{ledger.verifiedEpochs}</div>
            </div>
          </div>

          <pre className="code-block">{leakageReport.serializedPublicLedger}</pre>
        </section>
      </div>

      {/* Zero-Leakage Diff Inspector */}
      <section className="section-card">
        <div className="section-header">
          <div>
            <h2 className="section-title">Zero-Leakage Diff Inspector</h2>
            <p className="section-desc">
              Live cryptographic scan verifying none of the 5 private witness values appear in
              serialized Midnight public ledger JSON.
            </p>
          </div>
          <span
            className={`badge ${leakageReport.zeroLeakageVerified ? 'badge-emerald' : 'badge-rose'}`}
          >
            {leakageReport.zeroLeakageVerified
              ? `ZERO LEAKAGE VERIFIED (${leakageReport.withheldCount} Private Withheld / ${leakageReport.disclosedCount} Public)`
              : 'LEAKAGE DETECTED'}
          </span>
        </div>

        <div className="leakage-table">
          {leakageReport.checkedFields.map((item) => (
            <div key={item.witnessField} className={`leak-item ${item.foundInPublicLedger ? 'leaked' : ''}`}>
              <div className="leak-field">{item.label}</div>
              <div className="leak-preview">{item.rawPreview}</div>
              <div className="leak-status">
                {item.foundInPublicLedger ? 'LEAKED ON-CHAIN' : 'ABSENT FROM LEDGER'}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Interactive Panels */}
      <div className="tools-grid">
        {/* 1. Auditor Selective-Disclosure Receipt Verifier */}
        <section className="section-card" style={{ marginBottom: 0 }}>
          <h2 className="section-title">Auditor Selective-Disclosure Verifier</h2>
          <p className="section-desc" style={{ marginBottom: 12 }}>
            Calls <code>verifyAuditorReceipt(claimedReceiptHash)</code> to verify an off-chain
            auditor receipt against <code>ledger.auditorDisclosureHash</code>.
          </p>
          <div className="field" style={{ marginBottom: 10 }}>
            <label>claimedReceiptHash : Bytes&lt;32&gt;</label>
            <input
              value={receiptInput}
              onChange={(e) => setReceiptInput(e.target.value)}
              placeholder="0x..."
            />
          </div>
          <div className="btn-row" style={{ marginBottom: 10 }}>
            <button type="button" className="btn btn-emerald" onClick={handleVerifyReceipt}>
              verifyAuditorReceipt()
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setReceiptInput('0x' + 'ff'.repeat(32))}
            >
              Test Invalid Receipt
            </button>
          </div>
          {receiptResult && (
            <div className={`status-banner ${receiptResult.verified ? 'ok' : 'err'}`} style={{ marginBottom: 0 }}>
              <span>{receiptResult.detail}</span>
            </div>
          )}
        </section>

        {/* 2. Operator Key Rotation */}
        <section className="section-card" style={{ marginBottom: 0 }}>
          <h2 className="section-title">Operator Key Rotation</h2>
          <p className="section-desc" style={{ marginBottom: 12 }}>
            Calls <code>rotateOperator(domainTag, newAdminCommitment)</code>. Requires current{' '}
            <code>localSecretKey()</code> witness authorization.
          </p>
          <div className="field" style={{ marginBottom: 10 }}>
            <label>New Operator Secret Key (hashed off-chain to Bytes&lt;32&gt;)</label>
            <input
              value={newOperatorSecret}
              onChange={(e) => setNewOperatorSecret(e.target.value)}
            />
          </div>
          <div className="btn-row" style={{ marginBottom: 10 }}>
            <button type="button" className="btn btn-primary" onClick={() => void handleRotateOperator()}>
              rotateOperator()
            </button>
          </div>
          {rotationResult && (
            <div className="code-block" style={{ fontSize: '0.74rem' }}>
              {rotationResult}
            </div>
          )}
        </section>

        {/* 3. Compile Proof & Lace Midnight Wallet / Preprod */}
        <section className="section-card" style={{ marginBottom: 0 }}>
          <div className="panel-title-row" style={{ marginBottom: 8 }}>
            <h2 className="section-title">Compile Proof &amp; Lace Midnight</h2>
            <button type="button" className="btn" onClick={handleConnectLace}>
              {walletStatus === 'connected' ? 'Disconnect Lace' : 'Connect Lace (Preprod)'}
            </button>
          </div>
          <div className="kv-list">
            <div className="kv-row">
              <span className="kv-key">Compiler / Runtime</span>
              <span className="kv-val">
                compactc {COMPILE_PROOF.compactcVersion} &bull; @midnight-ntwrk/compact-runtime@
                {COMPILE_PROOF.runtimeVersion}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">SHA-256 contracts/shield_proof.compact</span>
              <span className="kv-val">{COMPILE_PROOF.sha256.contract}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">SHA-256 managed/shield_proof/contract/index.js</span>
              <span className="kv-val">{COMPILE_PROOF.sha256.compiledIndexJs}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Lace Midnight Wallet / Preprod Adapter</span>
              <span className="kv-val">
                {walletStatus === 'connected'
                  ? `Connected: ${walletAddress}`
                  : 'Ready for Midnight Preprod DApp Connector'}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
