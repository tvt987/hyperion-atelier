import { EURO_PARTICIPANTS } from './sepaEngine';
import type { ClearPaymentRequest, GraphTransferEdge, NettingObligation, ScenarioPreset } from './types';

const B = EURO_PARTICIPANTS;

export function buildScenarioTransfers(scenario: ScenarioPreset): GraphTransferEdge[] {
  const baseCommercial: GraphTransferEdge[] = [
    {
      txId: 'SCT-2026-0101',
      debtorIban: B[0].sampleIban, debtorBic: B[0].bic, debtorName: 'Siemens Mobility GmbH',
      creditorIban: B[2].sampleIban, creditorBic: B[2].bic, creditorName: 'Airbus Operations SAS',
      amountEur: 78_400, timestampOffsetSeconds: 4
    },
    {
      txId: 'SCT-2026-0102',
      debtorIban: B[2].sampleIban, debtorBic: B[2].bic, debtorName: 'Schneider Electric SE',
      creditorIban: B[4].sampleIban, creditorBic: B[4].bic, creditorName: 'ASML Lithography NV',
      amountEur: 64_250, timestampOffsetSeconds: 11
    },
    {
      txId: 'SCT-2026-0103',
      debtorIban: B[4].sampleIban, debtorBic: B[4].bic, debtorName: 'Philips Healthcare BV',
      creditorIban: B[7].sampleIban, creditorBic: B[7].bic, creditorName: 'Iberdrola Renewables SA',
      amountEur: 52_900, timestampOffsetSeconds: 19
    },
    {
      txId: 'SCT-2026-0104',
      debtorIban: B[7].sampleIban, debtorBic: B[7].bic, debtorName: 'Inditex Logistics SA',
      creditorIban: B[9].sampleIban, creditorBic: B[9].bic, creditorName: 'Enel Grid Solutions SpA',
      amountEur: 49_800, timestampOffsetSeconds: 26
    },
    {
      txId: 'SCT-2026-0105',
      debtorIban: B[9].sampleIban, debtorBic: B[9].bic, debtorName: 'Pirelli Industrial SpA',
      creditorIban: B[1].sampleIban, creditorBic: B[1].bic, creditorName: 'Bosch Rexroth AG',
      amountEur: 61_300, timestampOffsetSeconds: 34
    },
    {
      txId: 'SCT-2026-0106',
      debtorIban: B[1].sampleIban, debtorBic: B[1].bic, debtorName: 'Continental Automotive GmbH',
      creditorIban: B[3].sampleIban, creditorBic: B[3].bic, creditorName: 'Safran Aerospace SA',
      amountEur: 43_150, timestampOffsetSeconds: 42
    },
    {
      txId: 'SCT-2026-0107',
      debtorIban: B[5].sampleIban, debtorBic: B[5].bic, debtorName: 'Heineken Supply Chain BV',
      creditorIban: B[6].sampleIban, creditorBic: B[6].bic, creditorName: 'Telefonica Infra SA',
      amountEur: 37_600, timestampOffsetSeconds: 51
    },
    {
      txId: 'SCT-2026-0108',
      debtorIban: B[8].sampleIban, debtorBic: B[8].bic, debtorName: 'Leonardo Avionics SpA',
      creditorIban: B[0].sampleIban, creditorBic: B[0].bic, creditorName: 'Infineon Technologies AG',
      amountEur: 71_500, timestampOffsetSeconds: 60
    }
  ];

  if (scenario === 'layering_ring') {
    return [
      ...baseCommercial,
      {
        txId: 'AML-RING-901',
        debtorIban: B[10].sampleIban, debtorBic: B[10].bic, debtorName: 'Vektr Ofshore Holdings',
        creditorIban: B[11].sampleIban, creditorBic: B[11].bic, creditorName: 'Nordic Transit SPV',
        amountEur: 48_500, timestampOffsetSeconds: 12
      },
      {
        txId: 'AML-RING-902',
        debtorIban: B[11].sampleIban, debtorBic: B[11].bic, debtorName: 'Nordic Transit SPV',
        creditorIban: B[12].sampleIban, creditorBic: B[12].bic, creditorName: 'Kaspian Conduit DAC',
        amountEur: 47_900, timestampOffsetSeconds: 24
      },
      {
        txId: 'AML-RING-903',
        debtorIban: B[12].sampleIban, debtorBic: B[12].bic, debtorName: 'Kaspian Conduit DAC',
        creditorIban: B[0].sampleIban, creditorBic: B[0].bic, creditorName: 'Rhein Transit Clearing',
        amountEur: 47_100, timestampOffsetSeconds: 38
      },
      {
        txId: 'AML-RING-904',
        debtorIban: B[0].sampleIban, debtorBic: B[0].bic, debtorName: 'Rhein Transit Clearing',
        creditorIban: B[10].sampleIban, creditorBic: B[10].bic, creditorName: 'Vektr Ofshore Holdings',
        amountEur: 46_400, timestampOffsetSeconds: 52
      }
    ];
  }

  if (scenario === 'smurfing_burst') {
    return [
      ...baseCommercial,
      {
        txId: 'AML-SMF-801',
        debtorIban: B[0].sampleIban, debtorBic: B[0].bic, debtorName: 'Proxy Funnel Alpha',
        creditorIban: B[10].sampleIban, creditorBic: B[10].bic, creditorName: 'Luxembourg Holding Vault',
        amountEur: 9_650, timestampOffsetSeconds: 15
      },
      {
        txId: 'AML-SMF-802',
        debtorIban: B[2].sampleIban, debtorBic: B[2].bic, debtorName: 'Proxy Funnel Beta',
        creditorIban: B[10].sampleIban, creditorBic: B[10].bic, creditorName: 'Luxembourg Holding Vault',
        amountEur: 9_840, timestampOffsetSeconds: 42
      },
      {
        txId: 'AML-SMF-803',
        debtorIban: B[4].sampleIban, debtorBic: B[4].bic, debtorName: 'Proxy Funnel Gamma',
        creditorIban: B[10].sampleIban, creditorBic: B[10].bic, creditorName: 'Luxembourg Holding Vault',
        amountEur: 9_410, timestampOffsetSeconds: 78
      },
      {
        txId: 'AML-SMF-804',
        debtorIban: B[7].sampleIban, debtorBic: B[7].bic, debtorName: 'Proxy Funnel Delta',
        creditorIban: B[10].sampleIban, creditorBic: B[10].bic, creditorName: 'Luxembourg Holding Vault',
        amountEur: 9_790, timestampOffsetSeconds: 112
      }
    ];
  }

  if (scenario === 'sanctions_fuzzy') {
    return [
      ...baseCommercial,
      {
        txId: 'AML-OFAC-701',
        debtorIban: B[11].sampleIban, debtorBic: B[11].bic, debtorName: 'Nordic Shel Syndicate GmbH',
        creditorIban: B[1].sampleIban, creditorBic: B[1].bic, creditorName: 'Frankfurt Industrial Supply',
        amountEur: 84_000, timestampOffsetSeconds: 18
      },
      {
        txId: 'AML-OFAC-702',
        debtorIban: B[12].sampleIban, debtorBic: B[12].bic, debtorName: 'Kaspian Maritim Trade',
        creditorIban: B[3].sampleIban, creditorBic: B[3].bic, creditorName: 'Lyon Maritime Brokerage',
        amountEur: 56_500, timestampOffsetSeconds: 31
      }
    ];
  }

  return baseCommercial;
}

export type NettingBatchKey = 'frankfurt_peak' | 'eurozone_rush' | 'gridlock_ring';

export function buildNettingBatch(batch: NettingBatchKey): NettingObligation[] {
  if (batch === 'eurozone_rush') {
    return [
      { paymentId: 'ER-01', debtorBic: 'DEUTDEFFXXX', creditorBic: 'BNPAFRPPXXX', amountEur: 68_000_000 },
      { paymentId: 'ER-02', debtorBic: 'BNPAFRPPXXX', creditorBic: 'INGBNL2AXXX', amountEur: 49_000_000 },
      { paymentId: 'ER-03', debtorBic: 'INGBNL2AXXX', creditorBic: 'BSCHESMMXXX', amountEur: 36_000_000 },
      { paymentId: 'ER-04', debtorBic: 'BSCHESMMXXX', creditorBic: 'UNCRITMMXXX', amountEur: 44_000_000 },
      { paymentId: 'ER-05', debtorBic: 'UNCRITMMXXX', creditorBic: 'DEUTDEFFXXX', amountEur: 28_000_000 },
      { paymentId: 'ER-06', debtorBic: 'COBADEFFXXX', creditorBic: 'SOGEFRPPXXX', amountEur: 45_000_000 },
      { paymentId: 'ER-07', debtorBic: 'SOGEFRPPXXX', creditorBic: 'ABNANL2AXXX', amountEur: 26_000_000 },
      { paymentId: 'ER-08', debtorBic: 'ABNANL2AXXX', creditorBic: 'BBVAESMMXXX', amountEur: 31_000_000 },
      { paymentId: 'ER-09', debtorBic: 'BBVAESMMXXX', creditorBic: 'BCITITMMXXX', amountEur: 22_000_000 },
      { paymentId: 'ER-10', debtorBic: 'BCITITMMXXX', creditorBic: 'COBADEFFXXX', amountEur: 19_000_000 },
      { paymentId: 'ER-11', debtorBic: 'DEUTDEFFXXX', creditorBic: 'BCITITMMXXX', amountEur: 32_000_000 },
      { paymentId: 'ER-12', debtorBic: 'BNPAFRPPXXX', creditorBic: 'COBADEFFXXX', amountEur: 14_000_000 },
      { paymentId: 'ER-13', debtorBic: 'BSCHESMMXXX', creditorBic: 'DEUTDEFFXXX', amountEur: 18_000_000 },
      { paymentId: 'ER-14', debtorBic: 'SOGEFRPPXXX', creditorBic: 'UNCRITMMXXX', amountEur: 27_000_000 },
      { paymentId: 'ER-15', debtorBic: 'INGBNL2AXXX', creditorBic: 'ABNANL2AXXX', amountEur: 15_000_000 },
      { paymentId: 'ER-16', debtorBic: 'COBADEFFXXX', creditorBic: 'BBVAESMMXXX', amountEur: 26_000_000 }
    ];
  }

  if (batch === 'gridlock_ring') {
    return [
      { paymentId: 'GR-01', debtorBic: 'DEUTDEFFXXX', creditorBic: 'BNPAFRPPXXX', amountEur: 92_000_000 },
      { paymentId: 'GR-02', debtorBic: 'BNPAFRPPXXX', creditorBic: 'INGBNL2AXXX', amountEur: 74_000_000 },
      { paymentId: 'GR-03', debtorBic: 'INGBNL2AXXX', creditorBic: 'BSCHESMMXXX', amountEur: 62_000_000 },
      { paymentId: 'GR-04', debtorBic: 'BSCHESMMXXX', creditorBic: 'UNCRITMMXXX', amountEur: 58_000_000 },
      { paymentId: 'GR-05', debtorBic: 'UNCRITMMXXX', creditorBic: 'DEUTDEFFXXX', amountEur: 49_000_000 },
      { paymentId: 'GR-06', debtorBic: 'COBADEFFXXX', creditorBic: 'SOGEFRPPXXX', amountEur: 54_000_000 },
      { paymentId: 'GR-07', debtorBic: 'SOGEFRPPXXX', creditorBic: 'COBADEFFXXX', amountEur: 31_000_000 },
      { paymentId: 'GR-08', debtorBic: 'DEUTDEFFXXX', creditorBic: 'BSCHESMMXXX', amountEur: 28_000_000 },
      { paymentId: 'GR-09', debtorBic: 'COBADEFFXXX', creditorBic: 'UNCRITMMXXX', amountEur: 22_000_000 }
    ];
  }

  // Default: frankfurt_peak (exact -76.3% multilateral liquidity compression with sum(net) === 0.00 EUR)
  return [
    { paymentId: 'FP-01', debtorBic: 'DEUTDEFFXXX', creditorBic: 'BNPAFRPPXXX', amountEur: 54_000_000 },
    { paymentId: 'FP-02', debtorBic: 'BNPAFRPPXXX', creditorBic: 'INGBNL2AXXX', amountEur: 36_000_000 },
    { paymentId: 'FP-03', debtorBic: 'INGBNL2AXXX', creditorBic: 'BSCHESMMXXX', amountEur: 29_000_000 },
    { paymentId: 'FP-04', debtorBic: 'BSCHESMMXXX', creditorBic: 'UNCRITMMXXX', amountEur: 32_000_000 },
    { paymentId: 'FP-05', debtorBic: 'UNCRITMMXXX', creditorBic: 'DEUTDEFFXXX', amountEur: 24_200_000 },
    { paymentId: 'FP-06', debtorBic: 'COBADEFFXXX', creditorBic: 'SOGEFRPPXXX', amountEur: 38_000_000 },
    { paymentId: 'FP-07', debtorBic: 'SOGEFRPPXXX', creditorBic: 'ABNANL2AXXX', amountEur: 20_000_000 },
    { paymentId: 'FP-08', debtorBic: 'ABNANL2AXXX', creditorBic: 'BBVAESMMXXX', amountEur: 22_000_000 },
    { paymentId: 'FP-09', debtorBic: 'BBVAESMMXXX', creditorBic: 'BCITITMMXXX', amountEur: 18_000_000 },
    { paymentId: 'FP-10', debtorBic: 'BCITITMMXXX', creditorBic: 'COBADEFFXXX', amountEur: 16_000_000 },
    { paymentId: 'FP-11', debtorBic: 'DEUTDEFFXXX', creditorBic: 'COBADEFFXXX', amountEur: 28_000_000 },
    { paymentId: 'FP-12', debtorBic: 'BNPAFRPPXXX', creditorBic: 'DEUTDEFFXXX', amountEur: 14_000_000 },
    { paymentId: 'FP-13', debtorBic: 'BSCHESMMXXX', creditorBic: 'BNPAFRPPXXX', amountEur: 19_000_000 },
    { paymentId: 'FP-14', debtorBic: 'INGBNL2AXXX', creditorBic: 'BCITITMMXXX', amountEur: 21_000_000 },
    { paymentId: 'FP-15', debtorBic: 'COBADEFFXXX', creditorBic: 'BBVAESMMXXX', amountEur: 17_000_000 },
    { paymentId: 'FP-16', debtorBic: 'UNCRITMMXXX', creditorBic: 'ABNANL2AXXX', amountEur: 11_800_000 }
  ];
}

export function buildDefaultIsoPayments(): ClearPaymentRequest[] {
  return [
    {
      messageId: 'MSG-TIPS-20261204-001',
      endToEndId: 'E2E-SIEMENS-AIRBUS-01',
      debtorName: 'Siemens Mobility GmbH',
      debtorIban: B[0].sampleIban,
      debtorBic: B[0].bic,
      creditorName: 'Airbus Operations SAS',
      creditorIban: B[2].sampleIban,
      creditorBic: B[2].bic,
      amountEur: 74_850.00,
      currency: 'EUR',
      remittanceInfo: 'INV-2026-8841 High-Speed Rail Traction Components'
    },
    {
      messageId: 'MSG-TIPS-20261204-002',
      endToEndId: 'E2E-ASML-INFINEON-02',
      debtorName: 'ASML Lithography B.V.',
      debtorIban: B[4].sampleIban,
      debtorBic: B[4].bic,
      creditorName: 'Infineon Technologies AG',
      creditorIban: B[0].sampleIban,
      creditorBic: B[0].bic,
      amountEur: 92_400.50,
      currency: 'EUR',
      remittanceInfo: 'PO-99201 EUV Wafer Stage Optical Calibration'
    },
    {
      messageId: 'MSG-TIPS-20261204-003',
      endToEndId: 'E2E-IBERDROLA-ENEL-03',
      debtorName: 'Iberdrola Renewables SA',
      debtorIban: B[7].sampleIban,
      debtorBic: B[7].bic,
      creditorName: 'Enel Grid Solutions SpA',
      creditorIban: B[9].sampleIban,
      creditorBic: B[9].bic,
      amountEur: 48_250.00,
      currency: 'EUR',
      remittanceInfo: 'Cross-Border Grid Balancing Settlement Q4'
    }
  ];
}
