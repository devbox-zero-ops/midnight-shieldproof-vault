import crypto from 'node:crypto';
import * as compactRuntime from '@midnight-ntwrk/compact-runtime';
import { Contract, ledger } from '../../managed/shield_proof/contract/index.js';

const {
  CompactTypeBytes,
  CompactTypeVector,
  createCircuitContext,
  createConstructorContext,
  encodeCoinPublicKey,
  persistentHash,
  sampleContractAddress,
} = compactRuntime;

const bytes32VectorType = new CompactTypeVector(2, new CompactTypeBytes(32));

export function toBytes32(input) {
  if (input instanceof Uint8Array) {
    if (input.length === 32) return new Uint8Array(input);
    const out = new Uint8Array(32);
    out.set(input.subarray(0, 32));
    return out;
  }
  if (typeof input === 'string') {
    const clean = input.startsWith('0x') ? input.slice(2) : input;
    if (/^[0-9a-fA-F]{64}$/.test(clean)) {
      return new Uint8Array(Buffer.from(clean, 'hex'));
    }
    const out = new Uint8Array(32);
    const buf = Buffer.from(input, 'utf8');
    buf.copy(out, 0, 0, Math.min(buf.length, 32));
    return out;
  }
  throw new TypeError('Expected Uint8Array or string for Bytes<32>');
}

export function toHex(bytes) {
  return '0x' + Buffer.from(bytes).toString('hex');
}

export function randomBytes32() {
  return new Uint8Array(crypto.randomBytes(32));
}

export function computeAdminCommitment(domainTag, secretKey) {
  return persistentHash(bytes32VectorType, [toBytes32(domainTag), toBytes32(secretKey)]);
}

function makeWitnesses() {
  return {
    localSecretKey(context) {
      return [context.privateState, toBytes32(context.privateState.secretKey)];
    },
    privateReserveAmount(context) {
      return [context.privateState, BigInt(context.privateState.reserves)];
    },
    privateLiabilitiesAmount(context) {
      return [context.privateState, BigInt(context.privateState.liabilities)];
    },
    privateMaxSingleExposure(context) {
      return [context.privateState, BigInt(context.privateState.maxSingleExposure)];
    },
    privateAuditSalt(context) {
      return [context.privateState, toBytes32(context.privateState.auditSalt)];
    },
  };
}

export class ShieldProofSimulator {
  constructor({
    domainTag = 'SHIELDPROOF_TREASURY_V1',
    secretKey,
    reserves = 0n,
    liabilities = 0n,
    maxSingleExposure = 0n,
    auditSalt,
  }) {
    this.domainTag = toBytes32(domainTag);
    this.privateState = {
      secretKey: toBytes32(secretKey ?? randomBytes32()),
      reserves: BigInt(reserves),
      liabilities: BigInt(liabilities),
      maxSingleExposure: BigInt(maxSingleExposure),
      auditSalt: toBytes32(auditSalt ?? randomBytes32()),
    };
    this.witnesses = makeWitnesses();
    this.contract = new Contract(this.witnesses);
    this.contractAddress = sampleContractAddress();
    this.coinPublicKey = encodeCoinPublicKey('01'.repeat(32));
    this.contractState = null;
    this.zswapState = null;
    this.txHistory = [];
  }

  async deploy() {
    const ctorCtx = createConstructorContext(this.privateState, this.coinPublicKey);
    const result = await this.contract.initialState(ctorCtx);
    this.contractState = result.currentContractState;
    this.zswapState = result.currentZswapLocalState;
    this.privateState = result.currentPrivateState;
    return this.getLedgerState();
  }

  async _callCircuit(circuitId, args, privateOverrides = null) {
    if (!this.contractState) {
      throw new Error('Contract not deployed; call deploy() first');
    }
    const ps = privateOverrides
      ? {
          ...this.privateState,
          ...privateOverrides,
          ...(privateOverrides.secretKey ? { secretKey: toBytes32(privateOverrides.secretKey) } : {}),
          ...(privateOverrides.auditSalt ? { auditSalt: toBytes32(privateOverrides.auditSalt) } : {}),
        }
      : this.privateState;

    const ctx = createCircuitContext({
      circuitId,
      contractAddress: this.contractAddress,
      coinPublicKeyOrZswapState: this.zswapState,
      contractState: this.contractState,
      privateState: ps,
    });

    const res = await this.contract.impureCircuits[circuitId](ctx, ...args);
    this.contractState.data = res.context.callContext.currentQueryContext.state;
    this.zswapState = res.context.callContext.currentZswapLocalState;
    if (!privateOverrides && res.context.callContext.currentPrivateState !== undefined) {
      this.privateState = res.context.callContext.currentPrivateState;
    }
    this.txHistory.push({
      circuitId,
      gasCost: res.gasCost,
      timestamp: new Date().toISOString(),
    });
    return res.result;
  }

  async initializeTreasury(domainTag = this.domainTag) {
    return this._callCircuit('initializeTreasury', [toBytes32(domainTag)]);
  }

  async attestSolvency({
    domainTag = this.domainTag,
    requiredRatioBps,
    maxExposureBps,
    auditorPubKey,
    privateOverrides = null,
  }) {
    return this._callCircuit(
      'attestSolvency',
      [
        toBytes32(domainTag),
        BigInt(requiredRatioBps),
        BigInt(maxExposureBps),
        toBytes32(auditorPubKey),
      ],
      privateOverrides,
    );
  }

  async verifyAuditorReceipt(claimedReceiptHash) {
    return this._callCircuit('verifyAuditorReceipt', [toBytes32(claimedReceiptHash)]);
  }

  async rotateOperator({
    domainTag = this.domainTag,
    newAdminCommitment,
    newSecretKey = null,
    privateOverrides = null,
  }) {
    await this._callCircuit(
      'rotateOperator',
      [toBytes32(domainTag), toBytes32(newAdminCommitment)],
      privateOverrides,
    );
    if (newSecretKey) {
      this.privateState.secretKey = toBytes32(newSecretKey);
    }
  }

  getLedgerState() {
    if (!this.contractState) {
      throw new Error('Contract not deployed');
    }
    const raw = ledger(this.contractState.data);
    return {
      treasuryAdmin: toHex(raw.treasuryAdmin),
      epoch: raw.epoch,
      verifiedEpochs: raw.verifiedEpochs,
      latestCommitment: toHex(raw.latestCommitment),
      latestThresholdBps: raw.latestThresholdBps,
      latestMaxExposureBps: raw.latestMaxExposureBps,
      isSolvent: raw.isSolvent,
      policyCompliant: raw.policyCompliant,
      auditorDisclosureHash: toHex(raw.auditorDisclosureHash),
    };
  }

  getSerializedLedgerText() {
    const state = this.getLedgerState();
    return JSON.stringify(state, (_, v) => (typeof v === 'bigint' ? v.toString() : v));
  }
}
