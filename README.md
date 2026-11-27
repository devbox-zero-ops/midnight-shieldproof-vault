# ShieldProof Vault

[![Midnight Compact](https://img.shields.io/badge/Midnight_Compact-0.28.0-6366f1?style=flat-square)](https://midnight.network/)
[![compactc](https://img.shields.io/badge/compactc-0.36.1-4f46e5?style=flat-square)](https://docs.midnight.network/)
[![Runtime](https://img.shields.io/badge/compact--runtime-0.21.0-10b981?style=flat-square)](https://www.npmjs.com/package/@midnight-ntwrk/compact-runtime)
[![Tests](https://img.shields.io/badge/Tests-6%2F6_Passing-10b981?style=flat-square)](#verification--testing)
[![License](https://img.shields.io/badge/License-Apache--2.0-blue?style=flat-square)](./LICENSE)

**Privacy-Preserving Proof-of-Solvency, Concentration-Risk Attestation & Selective Auditor Disclosure on Midnight.**

- **Live Interactive Demo**: [https://devbox-zero-ops.github.io/midnight-shieldproof-vault/](https://devbox-zero-ops.github.io/midnight-shieldproof-vault/)
- **8-Slide Pitch Deck**: [https://devbox-zero-ops.github.io/midnight-shieldproof-vault/pitch-deck.html](https://devbox-zero-ops.github.io/midnight-shieldproof-vault/pitch-deck.html)

---

## Overview

Built for the **AKINDO Midnight Buildathon Wave 3**, **ShieldProof Vault** leverages the **Midnight Network** dual-ledger model and **Compact** zero-knowledge smart contracts so institutional treasuries, DAOs, stablecoin issuers, and RWA funds can cryptographically prove:

1. **Solvency Threshold Compliance**: `reserves * 10000 >= liabilities * requiredRatioBps` (e.g., $\ge 120.0\%$)
2. **Concentration Risk Cap**: `maxSingleExposure * 10000 <= reserves * maxExposureBps` (e.g., $\le 20.0\%$)
3. **Authorized Operator Identity**: `persistentHash([domainTag, localSecretKey()]) == treasuryAdmin`
4. **Selective Auditor Disclosure**: Generates an on-chain `auditorDisclosureHash` bound to `auditorPubKey` and `privateAuditSalt()`, verifiable via `verifyAuditorReceipt()` without exposing raw balances, counterparty amounts, or secret keys.

---

## Dual-Ledger Architecture

```mermaid
flowchart LR
    subgraph Private["Off-Chain Private Witness (Local Prover)"]
        W1["localSecretKey()"]
        W2["privateReserveAmount()"]
        W3["privateLiabilitiesAmount()"]
        W4["privateMaxSingleExposure()"]
        W5["privateAuditSalt()"]
    end

    subgraph Circuit["Compact ZK Circuit (shield_proof.compact)"]
        C1["initializeTreasury(domainTag)"]
        C2["attestSolvency(domainTag, reqBps, capBps, auditorPubKey)"]
        C3["verifyAuditorReceipt(claimedReceiptHash)"]
        C4["rotateOperator(domainTag, newAdminCommitment)"]
    end

    subgraph Public["Midnight Public Ledger (disclose())"]
        L1["treasuryAdmin, epoch, verifiedEpochs"]
        L2["latestCommitment, auditorDisclosureHash"]
        L3["latestThresholdBps, latestMaxExposureBps"]
        L4["isSolvent, policyCompliant"]
    end

    Private --> Circuit
    Circuit -->|"disclose() only"| Public
```

---

## Smart Contract & Compile Proof

The Compact contract lives at [`contracts/shield_proof.compact`](./contracts/shield_proof.compact) and is compiled with `compactc 0.36.1` targeting Compact language `0.28.0` and `@midnight-ntwrk/compact-runtime@0.21.0`.

| Artifact | Value |
| :--- | :--- |
| Compiler Version | `compactc 0.36.1` (`7fa3a117c5e7efe9d2c51da04263e5f0b3509144`) |
| Language / Runtime | `Compact 0.28.0` / `@midnight-ntwrk/compact-runtime@0.21.0` |
| Circuits (`4`) | `initializeTreasury`, `attestSolvency`, `verifyAuditorReceipt`, `rotateOperator` |
| Private Witnesses (`5`) | `localSecretKey`, `privateReserveAmount`, `privateLiabilitiesAmount`, `privateMaxSingleExposure`, `privateAuditSalt` |
| Public Ledger Fields (`9`) | `treasuryAdmin`, `epoch`, `verifiedEpochs`, `latestCommitment`, `latestThresholdBps`, `latestMaxExposureBps`, `isSolvent`, `policyCompliant`, `auditorDisclosureHash` |
| SHA-256 (`contracts/shield_proof.compact`) | `13c5828015dfd1db9b0913ee9fce4db25d9989fb5957e8431c52b18398f6a334` |
| SHA-256 (`managed/shield_proof/contract/index.js`) | `220bdbc1234a298ed2b118c8ab21ad8dd1b349abd550f776ad97bfeff2733f3b` |

Recompile the Compact contract (with `compactc` installed):

```bash
compactc contracts/shield_proof.compact managed/shield_proof
```

---

## Verification & Testing

### 1. Install Dependencies

```bash
npm install
```

### 2. Run Real `@midnight-ntwrk/compact-runtime@0.21.0` Test Suite

```bash
npm test
# or:
node --test test/shield_proof.test.mjs
```

All **6/6** tests pass, covering:
1. Treasury initialization & re-initialization guard
2. Valid solvent attestation (`130.3%` reserves, `12%` max exposure) with Zero-Leakage assertions
3. Insolvent breach rejection (`88.0% < 120.0%`)
4. Concentration cap breach rejection (`28.0% > 20.0%`)
5. Unauthorized operator rejection on `attestSolvency` & `rotateOperator`
6. Auditor selective-disclosure receipt verification (`verifyAuditorReceipt`) & operator key rotation (`rotateOperator`)

### 3. Run Interactive CLI Attestation

```bash
npm run cli
```

### 4. Launch Dual-Ledger Web App & Pitch Deck

```bash
npm run dev
```

Build production bundle (`dist/index.html` and `dist/pitch-deck.html`):

```bash
npm run build
```

---

## Project Structure

```text
midnight-shieldproof-vault/
├── contracts/shield_proof.compact       # Midnight Compact v0.28.0 smart contract
├── managed/shield_proof/                # compactc 0.36.1 compiled JS, ZKIR & keys
├── docs/compile-proof.json              # Verifiable compiler metadata & SHA-256 hashes
├── docs/pitch-deck.html                 # 8-slide interactive & printable pitch deck
├── public/pitch-deck.html               # Bundled pitch deck served at ./pitch-deck.html
├── src/simulator/shieldProofSimulator.mjs # Real compact-runtime 0.21.0 simulator
├── src/engine/midnightEngine.ts         # Browser-safe dual-ledger engine & diff inspector
├── src/App.tsx                          # Split-screen Dual-Ledger UI & verifier tools
├── cli/shieldproof-cli.mjs              # CLI verification runner
├── test/shield_proof.test.mjs           # 6/6 Node.js test suite
└── LICENSE                              # Apache License 2.0
```

---

## License

Licensed under the **Apache License, Version 2.0**. See [`LICENSE`](./LICENSE) for the full license text.
