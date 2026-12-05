export type Lang = 'en' | 'vi';

export type TabKey = 'hub3d' | 'pipeline' | 'netting' | 'isoXml';

export type ClearingStageMode = 'GROSS_CLEARING' | 'MULTILATERAL_NETTING' | 'AML_QUARANTINE';

export type StageLightingMode = 'DAYLIGHT' | 'NIGHT_AUDIT';

export type CameraPreset =
  | 'PROMENADE'
  | 'TIPS_VAULT'
  | 'NETTING_CONDUIT'
  | 'AML_CAGE'
  | 'NETWORK'
  | 'AML_RING'
  | 'TIPS_HUB';

export type ScenarioPreset = 'normal' | 'layering_ring' | 'smurfing_burst' | 'sanctions_fuzzy';

export interface EuroCorridorPavilion {
  bic: string;
  shortCode: string;
  name: string;
  city: string;
  countryCode: string;
  bankCode: string;
  sampleIban: string;
  prefundedTipsLiquidityEur: number;
  wing: 'NORTH' | 'SOUTH';
  slotIndex: number;
}

export interface EuroBankParticipant {
  bic: string;
  name: string;
  city: string;
  countryCode: string;
  bankCode: string;
  sampleIban: string;
  prefundedTipsLiquidityEur: number;
  isShellEntity?: boolean;
  angleDeg: number;
  ringRadius: number;
}

export interface IbanValidationResult {
  isValid: boolean;
  normalizedIban: string;
  formattedIban: string;
  countryCode: string;
  checkDigits: string;
  expectedLength: number;
  actualLength: number;
  mod97Remainder: number;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface BicValidationResult {
  isValid: boolean;
  normalizedBic: string;
  bankCode: string;
  countryCode: string;
  locationCode: string;
  branchCode: string;
  resolvedBankName: string | null;
  errorCode: string | null;
}

export interface ClearPaymentRequest {
  messageId?: string | null;
  endToEndId?: string | null;
  debtorName: string;
  debtorIban: string;
  debtorBic: string;
  creditorName: string;
  creditorIban: string;
  creditorBic: string;
  amountEur: number;
  currency?: string;
  remittanceInfo?: string;
  networkLoadFactor?: number;
  enforceSctInstLimit?: boolean;
  availableLiquidityEur?: number | null;
}

export interface LatencyStage {
  stageKey: string;
  label: string;
  durationMs: number;
  cumulativeMs: number;
  status: string;
}

export interface SanctionsMatch {
  inputName: string;
  matchedEntity: string;
  watchlistSource: string;
  programCode: string;
  jaroWinklerScore: number;
  levenshteinScore: number;
  compositeScore: number;
  isHit: boolean;
}

export interface ClearPaymentResponse {
  messageId: string;
  endToEndId: string;
  transactionId: string;
  pacs002Status: 'ACSC' | 'ACCP' | 'RJCT';
  isoReasonCode: string | null;
  isoReasonDescription: string | null;
  amountEur: number;
  currency: string;
  totalLatencyMs: number;
  targetSlaMs: number;
  hardEpcLimitMs: number;
  meetsTargetSla: boolean;
  meetsHardEpcLimit: boolean;
  debtorIbanCheck: IbanValidationResult;
  creditorIbanCheck: IbanValidationResult;
  debtorBicCheck: BicValidationResult;
  creditorBicCheck: BicValidationResult;
  inlineAmlScore: number;
  amlTier: 'CLEAR' | 'REVIEW' | 'HIGH_RISK' | 'QUARANTINED';
  watchlistHits: SanctionsMatch[];
  latencyWaterfall: LatencyStage[];
  settledTimestampUtc: string;
}

export interface GraphTransferEdge {
  txId: string;
  debtorIban: string;
  debtorBic: string;
  debtorName: string;
  creditorIban: string;
  creditorBic: string;
  creditorName: string;
  amountEur: number;
  timestampOffsetSeconds: number;
}

export interface LayeringCycleFinding {
  ringId: string;
  accountPath: string[];
  bicPath: string[];
  hopCount: number;
  cycleVolumeEur: number;
  retentionRatio: number;
  elapsedSeconds: number;
  severityScore: number;
  isoReasonCode: string;
}

export interface SmurfingBurstFinding {
  burstId: string;
  targetIban: string;
  targetName: string;
  splitCount: number;
  aggregateAmountEur: number;
  averageTicketEur: number;
  windowSeconds: number;
  sourceIbans: string[];
  severityScore: number;
}

export interface ScreenAmlResponse {
  evaluatedTransfers: number;
  compositeRiskScore: number;
  riskTier: 'CLEAR' | 'REVIEW' | 'HIGH_RISK' | 'QUARANTINED';
  quarantineActivated: boolean;
  sanctionsHits: SanctionsMatch[];
  layeringCycles: LayeringCycleFinding[];
  smurfingBursts: SmurfingBurstFinding[];
  quarantinedIbans: string[];
  quarantinedTxIds: string[];
  processingMs: number;
  isoReasonCode: string | null;
}

export interface NettingObligation {
  paymentId: string;
  debtorBic: string;
  creditorBic: string;
  amountEur: number;
}

export interface BankNetPosition {
  bic: string;
  bankName: string;
  countryCode: string;
  grossOutflowEur: number;
  grossInflowEur: number;
  bilateralNetOutflowEur: number;
  multilateralNetPositionEur: number;
  multilateralLiquidityNeededEur: number;
  liquidityFreedEur: number;
  liquiditySavingsPct: number;
  settlementRole: 'NET_PAYER' | 'NET_RECEIVER' | 'BALANCED';
}

export interface OffsettingLoop {
  bankCycle: string[];
  eliminatedFlowEur: number;
}

export interface NetLiquidityResponse {
  obligationCount: number;
  activeBankCount: number;
  grossLiquidityRequiredEur: number;
  bilateralNetLiquidityRequiredEur: number;
  multilateralNetLiquidityRequiredEur: number;
  liquiditySavedVsGrossEur: number;
  multilateralSavingsPct: number;
  bilateralSavingsPct: number;
  zeroSumInvariantResidualEur: number;
  zeroSumVerified: boolean;
  bankPositions: BankNetPosition[];
  eliminatedLoops: OffsettingLoop[];
}

export interface ExportIsoXmlResponse {
  pacs008MessageId: string;
  camt053StatementId: string;
  pacs008Schema: string;
  camt053Schema: string;
  transactionCount: number;
  controlSumEur: number;
  openingBalanceEur: number;
  closingBalanceEur: number;
  pacs008Xml: string;
  camt053Xml: string;
  pacs008Sha256: string;
  generatedAtUtc: string;
}
