import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EURO_CORRIDOR_BANKS,
  clearPayment,
  screenAmlGraph,
  solveMultilateralNetting,
  validateBic,
  validateIban
} from '../engine/sepaEngine';

interface GoldenVectors {
  schemaVersion: string;
  system: string;
  ibanVectors: Array<{
    id: string;
    input: string;
    countryCode: string;
    expectedLength: number;
    isValid: boolean;
    mod97Remainder: number;
    errorCode: string | null;
  }>;
  bicVectors: Array<{
    id: string;
    input: string;
    isValid: boolean;
    normalizedBic: string;
    countryCode: string;
    branchCode: string;
    resolvedBankName: string | null;
    errorCode: string | null;
  }>;
  clearingRulebookVectors: Array<{
    id: string;
    request: {
      messageId: string;
      endToEndId: string;
      debtorName: string;
      debtorIban: string;
      debtorBic: string;
      creditorName: string;
      creditorIban: string;
      creditorBic: string;
      amountEur: number;
      currency: string;
      networkLoadFactor: number;
      enforceSctInstLimit: boolean;
    };
    expected: {
      pacs002Status: string;
      isoReasonCode: string | null;
      meetsTargetSla?: boolean;
      meetsHardEpcLimit: boolean;
    };
  }>;
  multilateralNettingVector: {
    id: string;
    obligations: Array<{
      paymentId: string;
      debtorBic: string;
      creditorBic: string;
      amountEur: number;
    }>;
    expected: {
      obligationCount: number;
      activeBankCount: number;
      grossLiquidityRequiredEur: number;
      multilateralNetLiquidityRequiredEur: number;
      liquiditySavedVsGrossEur: number;
      multilateralSavingsPct: number;
      zeroSumInvariantResidualEur: number;
      zeroSumVerified: boolean;
    };
  };
  aml4HopCycleVector: {
    id: string;
    transfers: Array<{
      txId: string;
      debtorIban: string;
      debtorBic: string;
      debtorName: string;
      creditorIban: string;
      creditorBic: string;
      creditorName: string;
      amountEur: number;
      timestampOffsetSeconds: number;
    }>;
    expected: {
      evaluatedTransfers: number;
      quarantineActivated: boolean;
      riskTier: string;
      isoReasonCode: string;
      cycleCount: number;
      hopCount: number;
      cycleVolumeEur: number;
      retentionRatio: number;
      quarantinedTxIds: string[];
    };
  };
}

const rawJson = readFileSync(resolve(__dirname, '../../../tests/golden_vectors.json'), 'utf-8').replace(/^\uFEFF/, '');
const GOLDEN: GoldenVectors = JSON.parse(rawJson);

describe('Cross-Language Golden Vectors Parity (tests/golden_vectors.json)', () => {
  it('validates all 12 SEPA country ISO 13616 Mod-97 IBAN vectors and AC01 rejection vectors', () => {
    const validCountries = GOLDEN.ibanVectors.filter((v) => v.isValid).map((v) => v.countryCode);
    expect(validCountries).toHaveLength(12);

    for (const vec of GOLDEN.ibanVectors) {
      const res = validateIban(vec.input);
      expect(res.isValid, vec.id).toBe(vec.isValid);
      expect(res.countryCode, vec.id).toBe(vec.countryCode);
      expect(res.expectedLength, vec.id).toBe(vec.expectedLength);
      expect(res.mod97Remainder, vec.id).toBe(vec.mod97Remainder);
      expect(res.errorCode, vec.id).toBe(vec.errorCode);
    }
  });

  it('validates ISO 9362 BIC8/BIC11 vectors and 2x5 Euro-Corridor Bank Promenade pavilions', () => {
    expect(EURO_CORRIDOR_BANKS).toHaveLength(10);
    expect(EURO_CORRIDOR_BANKS.filter((b) => b.wing === 'NORTH').map((b) => b.countryCode)).toEqual([
      'DE', 'FR', 'NL', 'ES', 'IT'
    ]);
    expect(EURO_CORRIDOR_BANKS.filter((b) => b.wing === 'SOUTH').map((b) => b.countryCode)).toEqual([
      'BE', 'AT', 'IE', 'PT', 'FI'
    ]);

    for (const vec of GOLDEN.bicVectors) {
      const res = validateBic(vec.input);
      expect(res.isValid, vec.id).toBe(vec.isValid);
      expect(res.normalizedBic, vec.id).toBe(vec.normalizedBic);
      expect(res.countryCode, vec.id).toBe(vec.countryCode);
      expect(res.branchCode, vec.id).toBe(vec.branchCode);
      expect(res.resolvedBankName, vec.id).toBe(vec.resolvedBankName);
      expect(res.errorCode, vec.id).toBe(vec.errorCode);
    }
  });

  it('enforces SEPA Instant rulebook guards (ACSC <1.8s, >100k -> AM02, >10.0s -> TM01)', () => {
    for (const vec of GOLDEN.clearingRulebookVectors) {
      const res = clearPayment(vec.request);
      expect(res.pacs002Status, vec.id).toBe(vec.expected.pacs002Status);
      expect(res.isoReasonCode, vec.id).toBe(vec.expected.isoReasonCode);
      expect(res.meetsHardEpcLimit, vec.id).toBe(vec.expected.meetsHardEpcLimit);
      if (vec.expected.meetsTargetSla !== undefined) {
        expect(res.meetsTargetSla, vec.id).toBe(vec.expected.meetsTargetSla);
      }
      if (vec.expected.isoReasonCode === 'TM01') {
        expect(res.totalLatencyMs).toBeGreaterThan(10_000);
      }
    }
  });

  it('verifies exact multilateral netting conservation (sum(net) === 0.00 EUR & -76.3% compression)', () => {
    const { obligations, expected } = GOLDEN.multilateralNettingVector;
    const res = solveMultilateralNetting(obligations);
    expect(res.obligationCount).toBe(expected.obligationCount);
    expect(res.activeBankCount).toBe(expected.activeBankCount);
    expect(res.grossLiquidityRequiredEur).toBe(expected.grossLiquidityRequiredEur);
    expect(res.multilateralNetLiquidityRequiredEur).toBe(expected.multilateralNetLiquidityRequiredEur);
    expect(res.liquiditySavedVsGrossEur).toBe(expected.liquiditySavedVsGrossEur);
    expect(res.multilateralSavingsPct).toBe(expected.multilateralSavingsPct);
    expect(res.zeroSumInvariantResidualEur).toBe(expected.zeroSumInvariantResidualEur);
    expect(res.zeroSumVerified).toBe(expected.zeroSumVerified);

    const sumNet = res.bankPositions.reduce((acc, p) => acc + p.multilateralNetPositionEur, 0);
    expect(Math.abs(sumNet)).toBeLessThan(1e-9);
  });

  it('flags 4-hop cyclic AML wash trail deterministically with RR04 quarantine', () => {
    const { transfers, expected } = GOLDEN.aml4HopCycleVector;
    const res = screenAmlGraph(transfers, 0.80, 10_000, true);
    expect(res.evaluatedTransfers).toBe(expected.evaluatedTransfers);
    expect(res.quarantineActivated).toBe(expected.quarantineActivated);
    expect(res.riskTier).toBe(expected.riskTier);
    expect(res.isoReasonCode).toBe(expected.isoReasonCode);
    expect(res.layeringCycles).toHaveLength(expected.cycleCount);
    expect(res.layeringCycles[0].hopCount).toBe(expected.hopCount);
    expect(res.layeringCycles[0].isoReasonCode).toBe('RR04');
    expect(res.layeringCycles[0].cycleVolumeEur).toBe(expected.cycleVolumeEur);
    expect(res.layeringCycles[0].retentionRatio).toBe(expected.retentionRatio);
    expect(res.quarantinedTxIds).toEqual(expected.quarantinedTxIds);
  });
});
