import { describe, expect, it } from 'vitest';
import {
  CAMT053_NAMESPACE,
  EURO_PARTICIPANTS,
  PACS008_NAMESPACE,
  SEPA_COUNTRY_IBAN_LENGTHS,
  clearPayment,
  computeMod97,
  exportIso20022Bundle,
  formatIban,
  generateValidIban,
  jaroWinklerSimilarity,
  levenshteinDistance,
  levenshteinSimilarity,
  lookupBank,
  normalizeCode,
  screenAmlGraph,
  screenEntityName,
  solveMultilateralNetting,
  validateBic,
  validateIban
} from '../engine/sepaEngine';
import {
  buildDefaultIsoPayments,
  buildNettingBatch,
  buildScenarioTransfers
} from '../engine/presets';
import { TRANSLATIONS } from '../i18n/translations';

describe('ISO 13616 IBAN Mod-97 & ISO 9362 BIC Verification', () => {
  const countries: Array<[string, string, string, number]> = [
    ['DE', '50070010', '0175526300', 22],
    ['FR', '30004008', '010001574210085', 27],
    ['NL', 'INGB', '0004129876', 18],
    ['ES', '0182', '2320410201507891', 24],
    ['IT', 'X0306909', '400100000014829', 27],
    ['BE', '5100', '07547061', 16],
    ['AT', '19043', '00234573201', 20],
    ['IE', 'AIBK', '93115212345678', 22],
    ['LU', '001', '9400644750000', 20],
    ['FI', '1234', '5600000785', 18],
    ['PT', '0002', '01231234567890154', 25],
    ['GR', '0110', '1250000000012300695', 27]
  ];

  it.each(countries)('generates and validates Mod-97 IBAN for %s', (cc, bank, acct, expectedLen) => {
    const iban = generateValidIban(cc, bank, acct);
    const res = validateIban(iban);
    expect(res.isValid).toBe(true);
    expect(res.actualLength).toBe(expectedLen);
    expect(res.mod97Remainder).toBe(1);
    expect(res.errorCode).toBeNull();
  });

  it('supports formatted lowercase IBANs with spaces and hyphens', () => {
    const iban = generateValidIban('DE', '50070010', '0175526300');
    const formatted = formatIban(iban).toLowerCase().replace(/ /g, '-');
    const res = validateIban(formatted);
    expect(res.isValid).toBe(true);
    expect(res.normalizedIban).toBe(iban);
  });

  it('rejects corrupted IBAN check digit with AC01', () => {
    const valid = generateValidIban('FR', '30004008', '010001574210085');
    const wrongCheck = String(((Number(valid.slice(2, 4)) + 7) % 89) + 10).padStart(2, '0');
    const corrupt = `${valid.slice(0, 2)}${wrongCheck}${valid.slice(4)}`;
    const res = validateIban(corrupt);
    expect(res.isValid).toBe(false);
    expect(res.errorCode).toBe('AC01');
    expect(res.mod97Remainder).not.toBe(1);
  });

  it('rejects malformed or unsupported country IBANs', () => {
    expect(validateIban('').errorCode).toBe('AC01');
    expect(validateIban('DE12').errorCode).toBe('AC01');
    expect(validateIban('ZZ12500700100175526300').errorCode).toBe('AC01');
    expect(validateIban('DEAA500700100175526300').errorCode).toBe('AC01');
    expect(validateIban('DE8937040044053201300!').errorCode).toBe('AC01');
  });

  it('validates all 13 preconfigured Eurosystem participants', () => {
    expect(EURO_PARTICIPANTS.length).toBe(13);
    for (const p of EURO_PARTICIPANTS) {
      expect(validateIban(p.sampleIban).isValid).toBe(true);
      expect(validateBic(p.bic).isValid).toBe(true);
    }
  });

  it('validates 8-char and 11-char ISO 9362 BIC codes and resolves bank names', () => {
    const b8 = validateBic('deutdeff');
    expect(b8.isValid).toBe(true);
    expect(b8.normalizedBic).toBe('DEUTDEFFXXX');
    expect(b8.resolvedBankName).toBe('Deutsche Bank AG');

    const b11 = validateBic('BNPAFRPPXXX');
    expect(b11.isValid).toBe(true);
    expect(b11.countryCode).toBe('FR');
    expect(lookupBank('BNPAFRPP')?.city).toBe('Paris');
  });

  it('rejects malformed BIC codes with RC01', () => {
    expect(validateBic('SHORT').errorCode).toBe('RC01');
    expect(validateBic('1234DEFFXXX').errorCode).toBe('RC01');
    expect(validateBic('DEUT99FFXXX').errorCode).toBe('RC01');
    expect(validateBic('DEUTDEFFXXXX').errorCode).toBe('RC01');
  });

  it('computes exact streaming Mod-97 and normalizes codes cleanly', () => {
    expect(normalizeCode(' de 89-3704 ')).toBe('DE893704');
    expect(computeMod97('INVALID!')).toBe(-1);
    expect(Object.keys(SEPA_COUNTRY_IBAN_LENGTHS).length).toBe(12);
  });
});

describe('SCT Inst (<10s) Clearing Pipeline & Latency Waterfall', () => {
  const db = EURO_PARTICIPANTS[0];
  const bnp = EURO_PARTICIPANTS[2];

  it('settles valid SEPA Instant payment as ACSC under 1.8s target SLA', () => {
    const res = clearPayment({
      messageId: 'MSG-UNIT-01',
      endToEndId: 'E2E-UNIT-01',
      debtorName: 'Siemens Mobility GmbH',
      debtorIban: db.sampleIban,
      debtorBic: db.bic,
      creditorName: 'Airbus Operations SAS',
      creditorIban: bnp.sampleIban,
      creditorBic: bnp.bic,
      amountEur: 42_500.0
    });

    expect(res.pacs002Status).toBe('ACSC');
    expect(res.isoReasonCode).toBeNull();
    expect(res.meetsTargetSla).toBe(true);
    expect(res.meetsHardEpcLimit).toBe(true);
    expect(res.totalLatencyMs).toBeLessThan(1800);
    expect(res.latencyWaterfall).toHaveLength(5);
    expect(res.latencyWaterfall[4].status).toBe('SETTLED');
  });

  it('maintains strictly monotonic cumulative latency waterfall', () => {
    const res = clearPayment({
      debtorName: 'Bosch AG',
      debtorIban: db.sampleIban,
      debtorBic: db.bic,
      creditorName: 'ASML NV',
      creditorIban: EURO_PARTICIPANTS[4].sampleIban,
      creditorBic: EURO_PARTICIPANTS[4].bic,
      amountEur: 55_000.0
    });
    let sum = 0;
    for (const st of res.latencyWaterfall) {
      sum = Math.round((sum + st.durationMs) * 10) / 10;
      expect(st.cumulativeMs).toBe(sum);
    }
    expect(res.totalLatencyMs).toBe(sum);
  });

  it('rejects non-EUR currency with AC03', () => {
    const res = clearPayment({
      debtorName: 'A', debtorIban: db.sampleIban, debtorBic: db.bic,
      creditorName: 'B', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 1200, currency: 'USD'
    });
    expect(res.pacs002Status).toBe('RJCT');
    expect(res.isoReasonCode).toBe('AC03');
  });

  it('rejects invalid debtor or creditor IBAN with AC01', () => {
    const res = clearPayment({
      debtorName: 'A', debtorIban: 'DE00500700100175526300', debtorBic: db.bic,
      creditorName: 'B', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 1200
    });
    expect(res.pacs002Status).toBe('RJCT');
    expect(res.isoReasonCode).toBe('AC01');
  });

  it('rejects invalid BIC with RC01', () => {
    const res = clearPayment({
      debtorName: 'A', debtorIban: db.sampleIban, debtorBic: 'BAD',
      creditorName: 'B', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 1200
    });
    expect(res.pacs002Status).toBe('RJCT');
    expect(res.isoReasonCode).toBe('RC01');
  });

  it('rejects non-positive amount with AM09', () => {
    const res = clearPayment({
      debtorName: 'A', debtorIban: db.sampleIban, debtorBic: db.bic,
      creditorName: 'B', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 0
    });
    expect(res.pacs002Status).toBe('RJCT');
    expect(res.isoReasonCode).toBe('AM09');
  });

  it('rejects amount over EUR 100,000 when SCT Inst limit enforced (AM02) and allows override', () => {
    const rejected = clearPayment({
      debtorName: 'A', debtorIban: db.sampleIban, debtorBic: db.bic,
      creditorName: 'B', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 125_000, enforceSctInstLimit: true
    });
    expect(rejected.pacs002Status).toBe('RJCT');
    expect(rejected.isoReasonCode).toBe('AM02');

    const allowed = clearPayment({
      debtorName: 'A', debtorIban: db.sampleIban, debtorBic: db.bic,
      creditorName: 'B', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 125_000, enforceSctInstLimit: false
    });
    expect(allowed.pacs002Status).toBe('ACSC');
  });

  it('quarantines inline OFAC/EU fuzzy sanctions match with RR04', () => {
    const res = clearPayment({
      debtorName: 'Siemens AG', debtorIban: db.sampleIban, debtorBic: db.bic,
      creditorName: 'Vektr Ofshore Holding', creditorIban: EURO_PARTICIPANTS[10].sampleIban, creditorBic: EURO_PARTICIPANTS[10].bic,
      amountEur: 28_000
    });
    expect(res.pacs002Status).toBe('RJCT');
    expect(res.isoReasonCode).toBe('RR04');
    expect(res.amlTier).toBe('QUARANTINED');
    expect(res.watchlistHits.length).toBeGreaterThan(0);
  });

  it('rejects insufficient TIPS prefunded liquidity with AM04', () => {
    const res = clearPayment({
      debtorName: 'A', debtorIban: db.sampleIban, debtorBic: db.bic,
      creditorName: 'B', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 50_000, availableLiquidityEur: 15_000
    });
    expect(res.pacs002Status).toBe('RJCT');
    expect(res.isoReasonCode).toBe('AM04');
  });
});

describe('AML Sanctions Fuzzy Matching, Layering Cycles & Smurfing Detector', () => {
  it('computes accurate Levenshtein and Jaro-Winkler similarities', () => {
    expect(levenshteinDistance('SEPA', 'SEPA')).toBe(0);
    expect(levenshteinSimilarity('Vektor Offshore', 'Vektor Offshore')).toBe(1);
    expect(jaroWinklerSimilarity('Vektr Ofshore', 'Vektor Offshore')).toBeGreaterThan(0.9);
  });

  it.each([
    ['Vektor Offshore Holdings Ltd', 'VEKTOR OFFSHORE HOLDINGS LTD'],
    ['Vektr Ofshore Holding', 'VEKTOR OFFSHORE HOLDINGS LTD'],
    ['Nordic Shel Syndicate GmbH', 'NORDIC SHELL SYNDICATE GMBH'],
    ['Kaspian Maritim Trade', 'KASPIAN MARITIME TRADE SA'],
    ['Alborz Petrochem Clearing', 'ALBORZ PETROCHEMICAL CLEARING'],
    ['Sovereign Shado Trust', 'SOVEREIGN SHADOW TRUST AG']
  ])('flags obfuscated sanctioned entity "%s"', (input, matched) => {
    const hit = screenEntityName(input, 0.80);
    expect(hit).not.toBeNull();
    expect(hit?.matchedEntity).toBe(matched);
    expect(hit?.isHit).toBe(true);
  });

  it('clears benign European corporates without false positives', () => {
    expect(screenEntityName('Siemens Energy AG')).toBeNull();
    expect(screenEntityName('Airbus Operations SAS')).toBeNull();
    expect(screenEntityName('ASML Lithography NV')).toBeNull();
    expect(screenEntityName('Iberdrola Renewables SA')).toBeNull();
  });

  it('clears normal commercial scenario with zero quarantines', () => {
    const res = screenAmlGraph(buildScenarioTransfers('normal'));
    expect(res.riskTier).toBe('CLEAR');
    expect(res.quarantineActivated).toBe(false);
    expect(res.layeringCycles).toHaveLength(0);
    expect(res.smurfingBursts).toHaveLength(0);
    expect(res.sanctionsHits).toHaveLength(0);
  });

  it('detects and quarantines 4-hop shell layering ring scenario', () => {
    const res = screenAmlGraph(buildScenarioTransfers('layering_ring'));
    expect(res.riskTier).toBe('QUARANTINED');
    expect(res.quarantineActivated).toBe(true);
    expect(res.layeringCycles.length).toBeGreaterThanOrEqual(1);
    expect(res.layeringCycles[0].hopCount).toBe(4);
    expect(res.quarantinedTxIds).toContain('AML-RING-901');
  });

  it('detects and quarantines sub-10k EUR smurfing burst scenario', () => {
    const res = screenAmlGraph(buildScenarioTransfers('smurfing_burst'));
    expect(res.quarantineActivated).toBe(true);
    expect(res.smurfingBursts).toHaveLength(1);
    expect(res.smurfingBursts[0].splitCount).toBe(4);
    expect(res.smurfingBursts[0].aggregateAmountEur).toBeGreaterThan(35_000);
  });

  it('detects OFAC/EU fuzzy hits scenario and respects autoQuarantine=false', () => {
    const resOn = screenAmlGraph(buildScenarioTransfers('sanctions_fuzzy'), 0.80, 10000, true);
    expect(resOn.sanctionsHits.length).toBeGreaterThanOrEqual(2);
    expect(resOn.quarantineActivated).toBe(true);

    const resOff = screenAmlGraph(buildScenarioTransfers('sanctions_fuzzy'), 0.80, 10000, false);
    expect(resOff.sanctionsHits.length).toBeGreaterThanOrEqual(2);
    expect(resOff.quarantineActivated).toBe(false);
    expect(resOff.quarantinedTxIds).toHaveLength(0);
  });
});

describe('TARGET2 / TIPS Multilateral Liquidity Netting Solver', () => {
  it('achieves 62% to 78% liquidity savings on Frankfurt Peak batch with exact zero-sum', () => {
    const res = solveMultilateralNetting(buildNettingBatch('frankfurt_peak'));
    expect(res.zeroSumVerified).toBe(true);
    expect(res.zeroSumInvariantResidualEur).toBe(0);
    expect(res.multilateralSavingsPct).toBeGreaterThanOrEqual(62);
    expect(res.multilateralSavingsPct).toBeLessThanOrEqual(78);
    expect(res.multilateralNetLiquidityRequiredEur).toBeLessThan(res.bilateralNetLiquidityRequiredEur);
    expect(res.bilateralNetLiquidityRequiredEur).toBeLessThan(res.grossLiquidityRequiredEur);
    expect(res.eliminatedLoops.length).toBeGreaterThan(0);
  });

  it('achieves 62% to 78% multilateral savings on Eurozone Rush and Gridlock Ring batches', () => {
    const rush = solveMultilateralNetting(buildNettingBatch('eurozone_rush'));
    expect(rush.zeroSumVerified).toBe(true);
    expect(rush.multilateralSavingsPct).toBeGreaterThanOrEqual(62);
    expect(rush.multilateralSavingsPct).toBeLessThanOrEqual(78);

    const gridlock = solveMultilateralNetting(buildNettingBatch('gridlock_ring'));
    expect(gridlock.zeroSumVerified).toBe(true);
    expect(gridlock.multilateralSavingsPct).toBeGreaterThanOrEqual(62);
    expect(gridlock.multilateralSavingsPct).toBeLessThanOrEqual(78);
  });

  it('achieves 100% liquidity savings on symmetric 3-bank cycle', () => {
    const res = solveMultilateralNetting([
      { paymentId: '1', debtorBic: 'DEUTDEFFXXX', creditorBic: 'BNPAFRPPXXX', amountEur: 20_000_000 },
      { paymentId: '2', debtorBic: 'BNPAFRPPXXX', creditorBic: 'INGBNL2AXXX', amountEur: 20_000_000 },
      { paymentId: '3', debtorBic: 'INGBNL2AXXX', creditorBic: 'DEUTDEFFXXX', amountEur: 20_000_000 }
    ]);
    expect(res.multilateralNetLiquidityRequiredEur).toBe(0);
    expect(res.multilateralSavingsPct).toBe(100);
    expect(res.bankPositions.every((p) => p.settlementRole === 'BALANCED')).toBe(true);
  });

  it('handles empty obligations list gracefully', () => {
    const res = solveMultilateralNetting([]);
    expect(res.obligationCount).toBe(0);
    expect(res.zeroSumVerified).toBe(true);
    expect(res.bankPositions).toHaveLength(0);
  });
});

describe('ISO 20022 XML Exporter & Bilingual Zero-Emoji Guard', () => {
  it('exports valid escaped pacs.008.001.08 and camt.053.001.08 XML with parity', () => {
    const defaults = buildDefaultIsoPayments();
    defaults[0] = { ...defaults[0], debtorName: 'Rhein & Main <AG>' };
    const owner = EURO_PARTICIPANTS[0];

    const res = exportIso20022Bundle(owner.bic, owner.sampleIban, 10_000_000, defaults, 'MSG-TEST-8', 'STMT-TEST-8');
    expect(res.pacs008Schema).toBe(PACS008_NAMESPACE);
    expect(res.camt053Schema).toBe(CAMT053_NAMESPACE);
    expect(res.transactionCount).toBe(3);
    expect(res.controlSumEur).toBe(215_500.5);
    expect(res.pacs008Sha256).toHaveLength(64);
    expect(res.pacs008Xml).toContain('<LclInstrm><Cd>INST</Cd></LclInstrm>');
    expect(res.pacs008Xml).toContain('<ChrgBr>SLEV</ChrgBr>');
    expect(res.pacs008Xml).toContain('Rhein &amp; Main &lt;AG&gt;');
    expect(res.camt053Xml).toContain('<Cd>OPBD</Cd>');
    expect(res.camt053Xml).toContain('<Cd>CLBD</Cd>');
  });

  it('provides complete EN/VI translations with zero UI emojis', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const enBlob = JSON.stringify(TRANSLATIONS.en);
    const viBlob = JSON.stringify(TRANSLATIONS.vi);

    expect(enBlob).not.toMatch(emojiRegex);
    expect(viBlob).not.toMatch(emojiRegex);
    expect(TRANSLATIONS.en.tabs.hub3d).toContain('01');
    expect(TRANSLATIONS.vi.tabs.isoXml).toContain('04');
  });

  it('throws cleanly when generating IBAN for unsupported non-SEPA country', () => {
    expect(() => generateValidIban('US', '1234', '567890')).toThrow(/Unsupported SEPA country/);
  });

  it('scales latency cleanly under elevated TIPS load factor while preserving hard 10s limit', () => {
    const db = EURO_PARTICIPANTS[0];
    const bnp = EURO_PARTICIPANTS[2];
    const calm = clearPayment({
      messageId: 'MSG-LOAD-1', endToEndId: 'E2E-LOAD-1',
      debtorName: 'Siemens AG', debtorIban: db.sampleIban, debtorBic: db.bic,
      creditorName: 'Airbus SAS', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 25_000, networkLoadFactor: 1.0
    });
    const stressed = clearPayment({
      messageId: 'MSG-LOAD-1', endToEndId: 'E2E-LOAD-1',
      debtorName: 'Siemens AG', debtorIban: db.sampleIban, debtorBic: db.bic,
      creditorName: 'Airbus SAS', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 25_000, networkLoadFactor: 2.4
    });
    expect(stressed.totalLatencyMs).toBeGreaterThan(calm.totalLatencyMs);
    expect(stressed.meetsHardEpcLimit).toBe(true);
    expect(stressed.pacs002Status).toBe('ACSC');
  });

  it('flags inline REVIEW tier for single sub-threshold 9,500 EUR transfer', () => {
    const db = EURO_PARTICIPANTS[0];
    const bnp = EURO_PARTICIPANTS[2];
    const res = clearPayment({
      debtorName: 'Regional GmbH', debtorIban: db.sampleIban, debtorBic: db.bic,
      creditorName: 'Partner SAS', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
      amountEur: 9_500
    });
    expect(res.pacs002Status).toBe('ACSC');
    expect(res.amlTier).toBe('REVIEW');
    expect(res.inlineAmlScore).toBe(34.5);
  });

  it('computes exact camt.053 opening-to-closing balance delta for mixed credits and debits', () => {
    const owner = EURO_PARTICIPANTS[0];
    const bnp = EURO_PARTICIPANTS[2];
    const res = exportIso20022Bundle(owner.bic, owner.sampleIban, 1_000_000, [
      {
        debtorName: 'DB Client', debtorIban: owner.sampleIban, debtorBic: owner.bic,
        creditorName: 'BNP Client', creditorIban: bnp.sampleIban, creditorBic: bnp.bic,
        amountEur: 120_000
      },
      {
        debtorName: 'BNP Client', debtorIban: bnp.sampleIban, debtorBic: bnp.bic,
        creditorName: 'DB Client', creditorIban: owner.sampleIban, creditorBic: owner.bic,
        amountEur: 45_000
      }
    ]);
    expect(res.openingBalanceEur).toBe(1_000_000);
    expect(res.closingBalanceEur).toBe(925_000);
    expect(res.camt053Xml).toContain('<CdtDbtInd>DBIT</CdtDbtInd>');
    expect(res.camt053Xml).toContain('<CdtDbtInd>CRDT</CdtDbtInd>');
  });

  it('eliminates self-transfers and non-positive obligations in multilateral netting', () => {
    const res = solveMultilateralNetting([
      { paymentId: 'SELF', debtorBic: 'DEUTDEFFXXX', creditorBic: 'DEUTDEFFXXX', amountEur: 50_000_000 },
      { paymentId: 'NEG', debtorBic: 'DEUTDEFFXXX', creditorBic: 'BNPAFRPPXXX', amountEur: -10_000 },
      { paymentId: 'OK', debtorBic: 'DEUTDEFFXXX', creditorBic: 'BNPAFRPPXXX', amountEur: 5_000_000 }
    ]);
    expect(res.obligationCount).toBe(1);
    expect(res.grossLiquidityRequiredEur).toBe(5_000_000);
    expect(res.zeroSumVerified).toBe(true);
  });

  it('detects 3-hop rapid shell cycle with high value retention', () => {
    const a = EURO_PARTICIPANTS[10];
    const b = EURO_PARTICIPANTS[11];
    const c = EURO_PARTICIPANTS[12];
    const res = screenAmlGraph([
      { txId: 'C1', debtorIban: a.sampleIban, debtorBic: a.bic, debtorName: 'Node A', creditorIban: b.sampleIban, creditorBic: b.bic, creditorName: 'Node B', amountEur: 30_000, timestampOffsetSeconds: 0 },
      { txId: 'C2', debtorIban: b.sampleIban, debtorBic: b.bic, debtorName: 'Node B', creditorIban: c.sampleIban, creditorBic: c.bic, creditorName: 'Node C', amountEur: 29_100, timestampOffsetSeconds: 18 },
      { txId: 'C3', debtorIban: c.sampleIban, debtorBic: c.bic, debtorName: 'Node C', creditorIban: a.sampleIban, creditorBic: a.bic, creditorName: 'Node A', amountEur: 28_500, timestampOffsetSeconds: 35 }
    ]);
    expect(res.layeringCycles).toHaveLength(1);
    expect(res.layeringCycles[0].hopCount).toBe(3);
    expect(res.riskTier).toBe('QUARANTINED');
  });
});
