import type * as __compactRuntime from '@midnight-ntwrk/compact-runtime';

export type Witnesses<PS> = {
  localSecretKey(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  privateReserveAmount(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, bigint];
  privateLiabilitiesAmount(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, bigint];
  privateMaxSingleExposure(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, bigint];
  privateAuditSalt(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
}

export type ImpureCircuits<PS> = {
  initializeTreasury(context: __compactRuntime.CircuitContext<PS>,
                     domainTag_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  attestSolvency(context: __compactRuntime.CircuitContext<PS>,
                 domainTag_0: Uint8Array,
                 requiredRatioBps_0: bigint,
                 maxExposureBps_0: bigint,
                 auditorPubKey_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  verifyAuditorReceipt(context: __compactRuntime.CircuitContext<PS>,
                       claimedReceiptHash_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, boolean>>;
  rotateOperator(context: __compactRuntime.CircuitContext<PS>,
                 domainTag_0: Uint8Array,
                 newAdminCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type ProvableCircuits<PS> = {
  initializeTreasury(context: __compactRuntime.CircuitContext<PS>,
                     domainTag_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  attestSolvency(context: __compactRuntime.CircuitContext<PS>,
                 domainTag_0: Uint8Array,
                 requiredRatioBps_0: bigint,
                 maxExposureBps_0: bigint,
                 auditorPubKey_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  verifyAuditorReceipt(context: __compactRuntime.CircuitContext<PS>,
                       claimedReceiptHash_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, boolean>>;
  rotateOperator(context: __compactRuntime.CircuitContext<PS>,
                 domainTag_0: Uint8Array,
                 newAdminCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type PureCircuits = {
}

export type Circuits<PS> = {
  initializeTreasury(context: __compactRuntime.CircuitContext<PS>,
                     domainTag_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  attestSolvency(context: __compactRuntime.CircuitContext<PS>,
                 domainTag_0: Uint8Array,
                 requiredRatioBps_0: bigint,
                 maxExposureBps_0: bigint,
                 auditorPubKey_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  verifyAuditorReceipt(context: __compactRuntime.CircuitContext<PS>,
                       claimedReceiptHash_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, boolean>>;
  rotateOperator(context: __compactRuntime.CircuitContext<PS>,
                 domainTag_0: Uint8Array,
                 newAdminCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type Ledger = {
  readonly treasuryAdmin: Uint8Array;
  readonly epoch: bigint;
  readonly verifiedEpochs: bigint;
  readonly latestCommitment: Uint8Array;
  readonly latestThresholdBps: bigint;
  readonly latestMaxExposureBps: bigint;
  readonly isSolvent: boolean;
  readonly policyCompliant: boolean;
  readonly auditorDisclosureHash: Uint8Array;
}

export declare class Contract<PS = any, W extends Witnesses<PS> = Witnesses<PS>> {
  witnesses: W;
  circuits: Circuits<PS>;
  impureCircuits: ImpureCircuits<PS>;
  provableCircuits: ProvableCircuits<PS>;
  constructor(witnesses: W);
  initialState(context: __compactRuntime.ConstructorContext<PS>): Promise<__compactRuntime.ConstructorResult<PS>>;
}

export declare function ledger(state: __compactRuntime.StateValue | __compactRuntime.ChargedState): Ledger;
export declare const pureCircuits: PureCircuits;
export declare const expectedVk: Record<string, string>;
export declare const circuitSignatures: __compactRuntime.CircuitSignatures;
export declare const declaredInterfaces: __compactRuntime.DeclaredInterfaces;
