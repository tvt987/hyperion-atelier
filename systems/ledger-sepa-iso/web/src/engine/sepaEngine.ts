import type {
  BankNetPosition,
  BicValidationResult,
  ClearPaymentRequest,
  ClearPaymentResponse,
  EuroBankParticipant,
  EuroCorridorPavilion,
  ExportIsoXmlResponse,
  GraphTransferEdge,
  IbanValidationResult,
  LatencyStage,
  LayeringCycleFinding,
  NetLiquidityResponse,
  NettingObligation,
  OffsettingLoop,
  SanctionsMatch,
  ScreenAmlResponse,
  SmurfingBurstFinding
} from './types';

export const TARGET_SLA_MS = 1800.0;
export const HARD_EPC_LIMIT_MS = 10000.0;
export const SCT_INST_MAX_AMOUNT_EUR = 100000.0;
export const PACS008_NAMESPACE = 'urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08';
export const CAMT053_NAMESPACE = 'urn:iso:std:iso:20022:tech:xsd:camt.053.001.08';

export const SEPA_COUNTRY_IBAN_LENGTHS: Readonly<Record<string, number>> = {
  DE: 22,
  FR: 27,
  NL: 18,
  ES: 24,
  IT: 27,
  BE: 16,
  AT: 20,
  IE: 22,
  LU: 20,
  FI: 18,
  PT: 25,
  GR: 27
};

export interface WatchlistEntry {
  canonicalName: string;
  source: string;
  programCode: string;
}

export const SANCTIONED_WATCHLIST: readonly WatchlistEntry[] = [
  { canonicalName: 'VEKTOR OFFSHORE HOLDINGS LTD', source: 'EU-CFSP', programCode: 'EU-269/2014' },
  { canonicalName: 'NORDIC SHELL SYNDICATE GMBH', source: 'OFAC-SDN', programCode: 'EO-14024' },
  { canonicalName: 'KASPIAN MARITIME TRADE SA', source: 'EU-CFSP', programCode: 'EU-833/2014' },
  { canonicalName: 'ALBORZ PETROCHEMICAL CLEARING', source: 'OFAC-SDN', programCode: 'NPWMD' },
  { canonicalName: 'SOVEREIGN SHADOW TRUST AG', source: 'EU-CFSP', programCode: 'EU-2024/1745' },
  { canonicalName: 'BOSPHORUS TRANSIT HOLDINGS', source: 'OFAC-SDN', programCode: 'SYRIA-EO13582' }
];

export function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

export function round1(v: number): number {
  return Math.round((v + Number.EPSILON) * 10) / 10;
}

export function round4(v: number): number {
  return Math.round((v + Number.EPSILON) * 10000) / 10000;
}

export function normalizeCode(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function formatIban(normalized: string): string {
  if (!normalized) return '';
  return normalized.replace(/(.{4})(?=.)/g, '$1 ');
}

export function computeMod97(rearrangedAlphanumeric: string): number {
  let remainder = 0;
  for (let i = 0; i < rearrangedAlphanumeric.length; i++) {
    const code = rearrangedAlphanumeric.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      remainder = (remainder * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      const val = code - 65 + 10;
      remainder = (remainder * 10 + Math.floor(val / 10)) % 97;
      remainder = (remainder * 10 + (val % 10)) % 97;
    } else {
      return -1;
    }
  }
  return remainder;
}

export function generateValidIban(countryCode: string, bankCode: string, accountSeed: string): string {
  const cc = normalizeCode(countryCode);
  const targetLength = SEPA_COUNTRY_IBAN_LENGTHS[cc];
  if (!targetLength) {
    throw new Error(`Unsupported SEPA country code: ${countryCode}`);
  }
  const combined = normalizeCode(bankCode) + normalizeCode(accountSeed);
  const bbanLength = targetLength - 4;
  const bban = combined.length >= bbanLength ? combined.slice(0, bbanLength) : combined.padEnd(bbanLength, '0');
  const rem = computeMod97(bban + cc + '00');
  const checkDigits = String(98 - rem).padStart(2, '0');
  return cc + checkDigits + bban;
}

export const EURO_PARTICIPANTS: readonly EuroBankParticipant[] = [
  {
    bic: 'DEUTDEFFXXX', name: 'Deutsche Bank AG', city: 'Frankfurt', countryCode: 'DE',
    bankCode: '50070010', sampleIban: generateValidIban('DE', '50070010', '0175526300'),
    prefundedTipsLiquidityEur: 148_500_000, angleDeg: 0, ringRadius: 5.2
  },
  {
    bic: 'COBADEFFXXX', name: 'Commerzbank AG', city: 'Frankfurt', countryCode: 'DE',
    bankCode: '50040000', sampleIban: generateValidIban('DE', '50040000', '0448129000'),
    prefundedTipsLiquidityEur: 112_000_000, angleDeg: 36, ringRadius: 5.2
  },
  {
    bic: 'BNPAFRPPXXX', name: 'BNP Paribas SA', city: 'Paris', countryCode: 'FR',
    bankCode: '30004008', sampleIban: generateValidIban('FR', '30004008', '010001574210085'),
    prefundedTipsLiquidityEur: 164_000_000, angleDeg: 72, ringRadius: 5.2
  },
  {
    bic: 'SOGEFRPPXXX', name: 'Societe Generale', city: 'Paris', countryCode: 'FR',
    bankCode: '30003030', sampleIban: generateValidIban('FR', '30003030', '000501294810042'),
    prefundedTipsLiquidityEur: 98_500_000, angleDeg: 108, ringRadius: 5.2
  },
  {
    bic: 'INGBNL2AXXX', name: 'ING Bank N.V.', city: 'Amsterdam', countryCode: 'NL',
    bankCode: 'INGB', sampleIban: generateValidIban('NL', 'INGB', '0004129876'),
    prefundedTipsLiquidityEur: 118_000_000, angleDeg: 144, ringRadius: 5.2
  },
  {
    bic: 'ABNANL2AXXX', name: 'ABN AMRO Bank N.V.', city: 'Amsterdam', countryCode: 'NL',
    bankCode: 'ABNA', sampleIban: generateValidIban('NL', 'ABNA', '0417164300'),
    prefundedTipsLiquidityEur: 94_000_000, angleDeg: 180, ringRadius: 5.2
  },
  {
    bic: 'BBVAESMMXXX', name: 'Banco Bilbao Vizcaya', city: 'Madrid', countryCode: 'ES',
    bankCode: '0182', sampleIban: generateValidIban('ES', '0182', '2320410201507891'),
    prefundedTipsLiquidityEur: 104_000_000, angleDeg: 216, ringRadius: 5.2
  },
  {
    bic: 'BSCHESMMXXX', name: 'Banco Santander SA', city: 'Madrid', countryCode: 'ES',
    bankCode: '0049', sampleIban: generateValidIban('ES', '0049', '1500051234567892'),
    prefundedTipsLiquidityEur: 136_000_000, angleDeg: 252, ringRadius: 5.2
  },
  {
    bic: 'BCITITMMXXX', name: 'Intesa Sanpaolo SpA', city: 'Milan', countryCode: 'IT',
    bankCode: 'X0306909', sampleIban: generateValidIban('IT', 'X0306909', '400100000014829'),
    prefundedTipsLiquidityEur: 109_000_000, angleDeg: 288, ringRadius: 5.2
  },
  {
    bic: 'UNCRITMMXXX', name: 'UniCredit SpA', city: 'Milan', countryCode: 'IT',
    bankCode: 'K0200805', sampleIban: generateValidIban('IT', 'K0200805', '364000030098412'),
    prefundedTipsLiquidityEur: 121_000_000, angleDeg: 324, ringRadius: 5.2
  },
  {
    bic: 'SHLALULLXXX', name: 'Vektor Shell Clearing SA', city: 'Luxembourg', countryCode: 'LU',
    bankCode: '991', sampleIban: generateValidIban('LU', '991', '0007788123456'),
    prefundedTipsLiquidityEur: 8_500_000, isShellEntity: true, angleDeg: 22, ringRadius: 7.4
  },
  {
    bic: 'SHLBNL2AXXX', name: 'Nordic Transit SPV', city: 'Amsterdam', countryCode: 'NL',
    bankCode: 'SHLB', sampleIban: generateValidIban('NL', 'SHLB', '0009911452'),
    prefundedTipsLiquidityEur: 6_200_000, isShellEntity: true, angleDeg: 52, ringRadius: 7.6
  },
  {
    bic: 'SHLCIE2DXXX', name: 'Kaspian Conduit DAC', city: 'Dublin', countryCode: 'IE',
    bankCode: 'SHLC', sampleIban: generateValidIban('IE', 'SHLC', '90123456789012'),
    prefundedTipsLiquidityEur: 7_100_000, isShellEntity: true, angleDeg: 82, ringRadius: 7.4
  }
];

export const EURO_CORRIDOR_BANKS: readonly EuroCorridorPavilion[] = [
  // North Wing: DE, FR, NL, ES, IT
  {
    bic: 'DEUTDEFFXXX', shortCode: 'DEUT', name: 'Deutsche Bank AG', city: 'Frankfurt', countryCode: 'DE',
    bankCode: '50070010', sampleIban: generateValidIban('DE', '50070010', '0175526300'),
    prefundedTipsLiquidityEur: 148_500_000, wing: 'NORTH', slotIndex: 0
  },
  {
    bic: 'BNPAFRPPXXX', shortCode: 'BNPA', name: 'BNP Paribas SA', city: 'Paris', countryCode: 'FR',
    bankCode: '30004008', sampleIban: generateValidIban('FR', '30004008', '010001574210085'),
    prefundedTipsLiquidityEur: 164_000_000, wing: 'NORTH', slotIndex: 1
  },
  {
    bic: 'INGBNL2AXXX', shortCode: 'INGB', name: 'ING Bank N.V.', city: 'Amsterdam', countryCode: 'NL',
    bankCode: 'INGB', sampleIban: generateValidIban('NL', 'INGB', '0004129876'),
    prefundedTipsLiquidityEur: 118_000_000, wing: 'NORTH', slotIndex: 2
  },
  {
    bic: 'BSCHESMMXXX', shortCode: 'BSCH', name: 'Banco Santander SA', city: 'Madrid', countryCode: 'ES',
    bankCode: '0049', sampleIban: generateValidIban('ES', '0049', '1500051234567892'),
    prefundedTipsLiquidityEur: 136_000_000, wing: 'NORTH', slotIndex: 3
  },
  {
    bic: 'BCITITMMXXX', shortCode: 'BCIT', name: 'Intesa Sanpaolo SpA', city: 'Milan', countryCode: 'IT',
    bankCode: 'X0306909', sampleIban: generateValidIban('IT', 'X0306909', '400100000014829'),
    prefundedTipsLiquidityEur: 109_000_000, wing: 'NORTH', slotIndex: 4
  },
  // South Wing: BE, AT, IE, PT, FI
  {
    bic: 'KREDBEBBXXX', shortCode: 'KRED', name: 'KBC Bank NV', city: 'Brussels', countryCode: 'BE',
    bankCode: '7340', sampleIban: generateValidIban('BE', '7340', '01234567'),
    prefundedTipsLiquidityEur: 96_000_000, wing: 'SOUTH', slotIndex: 0
  },
  {
    bic: 'BKAUATWWXXX', shortCode: 'BKAU', name: 'UniCredit Bank Austria', city: 'Vienna', countryCode: 'AT',
    bankCode: '12000', sampleIban: generateValidIban('AT', '12000', '00123456789'),
    prefundedTipsLiquidityEur: 88_000_000, wing: 'SOUTH', slotIndex: 1
  },
  {
    bic: 'AIBKIE2DXXX', shortCode: 'AIBK', name: 'Allied Irish Banks plc', city: 'Dublin', countryCode: 'IE',
    bankCode: 'AIBK', sampleIban: generateValidIban('IE', 'AIBK', '93115212345678'),
    prefundedTipsLiquidityEur: 84_000_000, wing: 'SOUTH', slotIndex: 2
  },
  {
    bic: 'CGDIPTPLXXX', shortCode: 'CGDI', name: 'Caixa Geral de Depositos', city: 'Lisbon', countryCode: 'PT',
    bankCode: '0035', sampleIban: generateValidIban('PT', '0035', '06510001234567830'),
    prefundedTipsLiquidityEur: 79_000_000, wing: 'SOUTH', slotIndex: 3
  },
  {
    bic: 'NDEAFIHHXXX', shortCode: 'NDEA', name: 'Nordea Bank Abp', city: 'Helsinki', countryCode: 'FI',
    bankCode: '1572', sampleIban: generateValidIban('FI', '1572', '3000012345'),
    prefundedTipsLiquidityEur: 105_000_000, wing: 'SOUTH', slotIndex: 4
  }
];

const PARTICIPANT_BY_BIC = new Map<string, EuroBankParticipant>([
  ...EURO_CORRIDOR_BANKS.map((p): [string, EuroBankParticipant] => [
    p.bic.toUpperCase(),
    {
      bic: p.bic,
      name: p.name,
      city: p.city,
      countryCode: p.countryCode,
      bankCode: p.bankCode,
      sampleIban: p.sampleIban,
      prefundedTipsLiquidityEur: p.prefundedTipsLiquidityEur,
      angleDeg: 0,
      ringRadius: 5.2
    }
  ]),
  ...EURO_PARTICIPANTS.map((p): [string, EuroBankParticipant] => [p.bic.toUpperCase(), p])
]);

export function lookupBank(bic: string | null | undefined): EuroBankParticipant | undefined {
  let norm = normalizeCode(bic);
  if (norm.length === 8) norm += 'XXX';
  return PARTICIPANT_BY_BIC.get(norm);
}

export function validateIban(rawIban: string | null | undefined): IbanValidationResult {
  const normalized = normalizeCode(rawIban);
  if (normalized.length < 4) {
    return {
      isValid: false, normalizedIban: normalized, formattedIban: formatIban(normalized),
      countryCode: '', checkDigits: '', expectedLength: 0, actualLength: normalized.length,
      mod97Remainder: -1, errorCode: 'AC01', errorMessage: 'IBAN too short for ISO 13616 structure.'
    };
  }
  const countryCode = normalized.slice(0, 2);
  const checkDigits = normalized.slice(2, 4);

  if (!/^[A-Z]{2}$/.test(countryCode)) {
    return {
      isValid: false, normalizedIban: normalized, formattedIban: formatIban(normalized),
      countryCode, checkDigits, expectedLength: 0, actualLength: normalized.length,
      mod97Remainder: -1, errorCode: 'AC01', errorMessage: 'Invalid ISO 3166 country prefix in IBAN.'
    };
  }
  if (!/^[0-9]{2}$/.test(checkDigits)) {
    return {
      isValid: false, normalizedIban: normalized, formattedIban: formatIban(normalized),
      countryCode, checkDigits, expectedLength: 0, actualLength: normalized.length,
      mod97Remainder: -1, errorCode: 'AC01', errorMessage: 'IBAN check digits must be numeric.'
    };
  }
  const expectedLength = SEPA_COUNTRY_IBAN_LENGTHS[countryCode];
  if (!expectedLength) {
    return {
      isValid: false, normalizedIban: normalized, formattedIban: formatIban(normalized),
      countryCode, checkDigits, expectedLength: 0, actualLength: normalized.length,
      mod97Remainder: -1, errorCode: 'AC01', errorMessage: `Country code '${countryCode}' is outside configured SEPA Eurozone registry.`
    };
  }
  if (normalized.length !== expectedLength) {
    return {
      isValid: false, normalizedIban: normalized, formattedIban: formatIban(normalized),
      countryCode, checkDigits, expectedLength, actualLength: normalized.length,
      mod97Remainder: -1, errorCode: 'AC01',
      errorMessage: `Invalid IBAN length for ${countryCode}: expected ${expectedLength}, got ${normalized.length}.`
    };
  }
  if (!/^[A-Z0-9]+$/.test(normalized)) {
    return {
      isValid: false, normalizedIban: normalized, formattedIban: formatIban(normalized),
      countryCode, checkDigits, expectedLength, actualLength: normalized.length,
      mod97Remainder: -1, errorCode: 'AC01', errorMessage: 'IBAN contains non-alphanumeric characters.'
    };
  }
  const rearranged = normalized.slice(4) + normalized.slice(0, 4);
  const mod97 = computeMod97(rearranged);
  const isValid = mod97 === 1;
  return {
    isValid,
    normalizedIban: normalized,
    formattedIban: formatIban(normalized),
    countryCode,
    checkDigits,
    expectedLength,
    actualLength: normalized.length,
    mod97Remainder: mod97,
    errorCode: isValid ? null : 'AC01',
    errorMessage: isValid ? null : `ISO 13616 Mod-97 checksum failed (remainder=${mod97}, expected=1).`
  };
}

export function validateBic(rawBic: string | null | undefined): BicValidationResult {
  const normalized = normalizeCode(rawBic);
  if (normalized.length !== 8 && normalized.length !== 11) {
    return {
      isValid: false, normalizedBic: normalized, bankCode: '', countryCode: '',
      locationCode: '', branchCode: '', resolvedBankName: null, errorCode: 'RC01'
    };
  }
  const bankCode = normalized.slice(0, 4);
  const countryCode = normalized.slice(4, 6);
  const locationCode = normalized.slice(6, 8);
  const branchCode = normalized.length === 11 ? normalized.slice(8, 11) : 'XXX';

  const isValid =
    /^[A-Z]{4}$/.test(bankCode) &&
    /^[A-Z]{2}$/.test(countryCode) &&
    /^[A-Z0-9]{2}$/.test(locationCode) &&
    /^[A-Z0-9]{3}$/.test(branchCode);

  const canonical = normalized.length === 8 ? normalized + 'XXX' : normalized;
  const bank = PARTICIPANT_BY_BIC.get(canonical);
  return {
    isValid,
    normalizedBic: canonical,
    bankCode,
    countryCode,
    locationCode,
    branchCode,
    resolvedBankName: bank ? bank.name : null,
    errorCode: isValid ? null : 'RC01'
  };
}

export function normalizeEntityName(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  let curr = new Array<number>(b.length + 1).fill(0);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

export function levenshteinSimilarity(a: string, b: string): number {
  const na = normalizeEntityName(a);
  const nb = normalizeEntityName(b);
  const maxLen = Math.max(na.length, nb.length);
  if (maxLen === 0) return 0;
  return round4(1 - levenshteinDistance(na, nb) / maxLen);
}

export function jaroWinklerSimilarity(s1Raw: string, s2Raw: string): number {
  const s1 = normalizeEntityName(s1Raw);
  const s2 = normalizeEntityName(s2Raw);
  if (!s1.length || !s2.length) return 0;
  if (s1 === s2) return 1;

  const matchDistance = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1);
  const s1Matches = new Array<boolean>(s1.length).fill(false);
  const s2Matches = new Array<boolean>(s2.length).fill(false);

  let matches = 0;
  for (let i = 0; i < s1.length; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, s2.length);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < s1.length; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }

  const jaro = (matches / s1.length + matches / s2.length + (matches - transpositions / 2) / matches) / 3;
  let prefix = 0;
  const maxPrefix = Math.min(4, Math.min(s1.length, s2.length));
  for (let i = 0; i < maxPrefix; i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return round4(jaro + prefix * 0.1 * (1 - jaro));
}

function stripLegalSuffix(upperNormalized: string): string {
  const suffixes = [' LTD', ' GMBH', ' SA', ' AG', ' NV', ' SPA', ' LLC', ' DAC', ' SPV'];
  let current = upperNormalized;
  for (const suffix of suffixes) {
    if (current.endsWith(suffix)) {
      current = current.slice(0, -suffix.length).trimEnd();
    }
  }
  return current;
}

export function screenEntityName(entityName: string | null | undefined, threshold = 0.80): SanctionsMatch | null {
  const normalized = normalizeEntityName(entityName);
  if (normalized.length < 4) return null;

  let best: SanctionsMatch | null = null;
  for (const entry of SANCTIONED_WATCHLIST) {
    let jw = jaroWinklerSimilarity(normalized, entry.canonicalName);
    let lev = levenshteinSimilarity(normalized, entry.canonicalName);
    let composite = round4(0.55 * jw + 0.45 * lev);

    const coreInput = stripLegalSuffix(normalized);
    const coreTarget = stripLegalSuffix(entry.canonicalName);
    if (coreInput.length >= 5 && coreTarget.length >= 5) {
      const coreJw = jaroWinklerSimilarity(coreInput, coreTarget);
      const coreLev = levenshteinSimilarity(coreInput, coreTarget);
      const coreComp = round4(0.55 * coreJw + 0.45 * coreLev);
      if (coreComp > composite) {
        jw = coreJw;
        lev = coreLev;
        composite = coreComp;
      }
    }

    if (!best || composite > best.compositeScore) {
      best = {
        inputName: entityName ?? '',
        matchedEntity: entry.canonicalName,
        watchlistSource: entry.source,
        programCode: entry.programCode,
        jaroWinklerScore: jw,
        levenshteinScore: lev,
        compositeScore: composite,
        isHit: composite >= threshold
      };
    }
  }
  return best && best.isHit ? best : null;
}

function canonicalCycleSignature(nodes: string[]): string {
  if (nodes.length === 0) return '';
  let minIdx = 0;
  for (let i = 1; i < nodes.length; i++) {
    if (nodes[i] < nodes[minIdx]) minIdx = i;
  }
  const rotated: string[] = [];
  for (let i = 0; i < nodes.length; i++) {
    rotated.push(nodes[(minIdx + i) % nodes.length]);
  }
  return rotated.join('->');
}

export function screenAmlGraph(
  transfers: readonly GraphTransferEdge[],
  fuzzyMatchThreshold = 0.80,
  smurfingThresholdEur = 10000.0,
  autoQuarantine = true
): ScreenAmlResponse {
  const threshold = Math.min(0.99, Math.max(0.55, fuzzyMatchThreshold));
  const smurfCeiling = smurfingThresholdEur > 0 ? smurfingThresholdEur : 10000.0;

  const sanctionsHits: SanctionsMatch[] = [];
  const seenNames = new Set<string>();
  const quarantinedIbans = new Set<string>();
  const quarantinedTxIds = new Set<string>();

  for (const tx of transfers) {
    const dHit = screenEntityName(tx.debtorName, threshold);
    if (dHit) {
      const key = `${tx.debtorName}|${dHit.matchedEntity}`;
      if (!seenNames.has(key)) {
        seenNames.add(key);
        sanctionsHits.push(dHit);
      }
      quarantinedIbans.add(normalizeCode(tx.debtorIban));
      quarantinedTxIds.add(tx.txId);
    }
    const cHit = screenEntityName(tx.creditorName, threshold);
    if (cHit) {
      const key = `${tx.creditorName}|${cHit.matchedEntity}`;
      if (!seenNames.has(key)) {
        seenNames.add(key);
        sanctionsHits.push(cHit);
      }
      quarantinedIbans.add(normalizeCode(tx.creditorIban));
      quarantinedTxIds.add(tx.txId);
    }
  }

  // Layering cycle DFS (3..5 hops)
  const adjacency = new Map<string, GraphTransferEdge[]>();
  const ibanToBic = new Map<string, string>();
  for (const tx of transfers) {
    const from = normalizeCode(tx.debtorIban);
    const to = normalizeCode(tx.creditorIban);
    if (!from || !to || from === to) continue;
    const list = adjacency.get(from) ?? [];
    list.push(tx);
    adjacency.set(from, list);
    ibanToBic.set(from, normalizeCode(tx.debtorBic));
    ibanToBic.set(to, normalizeCode(tx.creditorBic));
  }

  const cycles: LayeringCycleFinding[] = [];
  const seenSigs = new Set<string>();
  const sortedNodes = Array.from(adjacency.keys()).sort();

  const dfs = (
    startNode: string,
    current: string,
    visited: Set<string>,
    pathNodes: string[],
    pathEdges: GraphTransferEdge[]
  ) => {
    if (pathEdges.length >= 5) return;
    const edges = adjacency.get(current);
    if (!edges) return;

    for (const edge of edges) {
      const next = normalizeCode(edge.creditorIban);
      if (next === startNode && pathEdges.length >= 2) {
        const cycleEdges = [...pathEdges, edge];
        const sig = canonicalCycleSignature(pathNodes);
        if (seenSigs.has(sig)) continue;
        seenSigs.add(sig);

        const amounts = cycleEdges.map((e) => e.amountEur);
        const minAmt = Math.min(...amounts);
        const maxAmt = Math.max(...amounts);
        const retention = maxAmt > 0 ? round4(minAmt / maxAmt) : 0;
        const ts = cycleEdges.map((e) => e.timestampOffsetSeconds);
        const elapsed = Math.max(1, Math.max(...ts) - Math.min(...ts));

        if (retention >= 0.72) {
          const closedPath = [...pathNodes, startNode];
          const bicPath = closedPath.map((n) => ibanToBic.get(n) ?? 'UNKNOWN');
          const severity = round1(Math.min(100, Math.max(0, 70 + retention * 25 + (elapsed <= 120 ? 5 : 0))));
          cycles.push({
            ringId: `RING-${String(cycles.length + 1).padStart(2, '0')}`,
            accountPath: closedPath,
            bicPath,
            hopCount: cycleEdges.length,
            cycleVolumeEur: round2(amounts.reduce((a, b) => a + b, 0)),
            retentionRatio: retention,
            elapsedSeconds: elapsed,
            severityScore: severity,
            isoReasonCode: 'RR04'
          });
          for (const acct of pathNodes) quarantinedIbans.add(acct);
          for (const ce of cycleEdges) quarantinedTxIds.add(ce.txId);
        }
      } else if (!visited.has(next) && next > startNode) {
        visited.add(next);
        pathNodes.push(next);
        pathEdges.push(edge);
        dfs(startNode, next, visited, pathNodes, pathEdges);
        pathEdges.pop();
        pathNodes.pop();
        visited.delete(next);
      }
    }
  };

  for (const startNode of sortedNodes) {
    dfs(startNode, startNode, new Set([startNode]), [startNode], []);
  }

  // Smurfing burst detection
  const lowerBand = smurfCeiling * 0.78;
  const grouped = new Map<string, GraphTransferEdge[]>();
  for (const tx of transfers) {
    if (tx.amountEur >= lowerBand && tx.amountEur < smurfCeiling) {
      const target = normalizeCode(tx.creditorIban);
      const list = grouped.get(target) ?? [];
      list.push(tx);
      grouped.set(target, list);
    }
  }

  const bursts: SmurfingBurstFinding[] = [];
  for (const [targetIban, list] of grouped.entries()) {
    const ordered = [...list].sort((a, b) => a.timestampOffsetSeconds - b.timestampOffsetSeconds);
    if (ordered.length < 3) continue;
    const windowSec = Math.max(1, ordered[ordered.length - 1].timestampOffsetSeconds - ordered[0].timestampOffsetSeconds);
    const aggregate = round2(ordered.reduce((s, t) => s + t.amountEur, 0));
    if (aggregate > smurfCeiling * 2.2 && windowSec <= 900) {
      const sources = Array.from(new Set(ordered.map((t) => normalizeCode(t.debtorIban)))).sort();
      const severity = round1(Math.min(99.5, 68 + ordered.length * 5.2));
      bursts.push({
        burstId: `SMURF-${String(bursts.length + 1).padStart(2, '0')}`,
        targetIban,
        targetName: ordered[0].creditorName,
        splitCount: ordered.length,
        aggregateAmountEur: aggregate,
        averageTicketEur: round2(aggregate / ordered.length),
        windowSeconds: windowSec,
        sourceIbans: sources,
        severityScore: severity
      });
      quarantinedIbans.add(targetIban);
      for (const s of sources) quarantinedIbans.add(s);
      for (const tx of ordered) quarantinedTxIds.add(tx.txId);
    }
  }

  let score = 6.0;
  if (sanctionsHits.length > 0) {
    const maxSanction = Math.max(...sanctionsHits.map((h) => h.compositeScore));
    score += 68.0 + (maxSanction - 0.80) * 110.0;
  }
  if (cycles.length > 0) {
    const maxRet = Math.max(...cycles.map((c) => c.retentionRatio));
    score += Math.min(76.0, cycles.length * 56.0 + maxRet * 20.0);
  }
  if (bursts.length > 0) {
    const maxSplits = Math.max(...bursts.map((b) => b.splitCount));
    score += Math.min(68.0, bursts.length * 48.0 + maxSplits * 4.5);
  }

  const compositeRiskScore = round1(Math.min(100, Math.max(0, score)));
  const riskTier: ScreenAmlResponse['riskTier'] =
    compositeRiskScore >= 75 ? 'QUARANTINED' :
    compositeRiskScore >= 50 ? 'HIGH_RISK' :
    compositeRiskScore >= 25 ? 'REVIEW' : 'CLEAR';

  const hasAnomaly = sanctionsHits.length > 0 || cycles.length > 0 || bursts.length > 0;
  const quarantineActivated = autoQuarantine && hasAnomaly;
  const processingMs = round1(18.4 + transfers.length * 2.15 + cycles.length * 9.6 + bursts.length * 6.4);

  return {
    evaluatedTransfers: transfers.length,
    compositeRiskScore,
    riskTier,
    quarantineActivated,
    sanctionsHits,
    layeringCycles: cycles,
    smurfingBursts: bursts,
    quarantinedIbans: quarantineActivated ? Array.from(quarantinedIbans).sort() : [],
    quarantinedTxIds: quarantineActivated ? Array.from(quarantinedTxIds).sort() : [],
    processingMs,
    isoReasonCode: hasAnomaly ? 'RR04' : null
  };
}

function hashDeterministic(input: string): number {
  let hash = 23;
  for (let i = 0; i < input.length; i++) {
    hash = (Math.imul(hash, 31) + input.charCodeAt(i)) | 0;
  }
  return hash === -2147483648 ? 0 : Math.abs(hash);
}

export function clearPayment(request: ClearPaymentRequest): ClearPaymentResponse {
  const loadFactor = Math.min(16.0, Math.max(0.5, request.networkLoadFactor && request.networkLoadFactor > 0 ? request.networkLoadFactor : 1.0));
  const currency = (request.currency ?? 'EUR').trim().toUpperCase();
  const enforceLimit = request.enforceSctInstLimit ?? true;

  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const msgId = request.messageId?.trim() || `MSG-SCT-${dateStamp}-${String(hashDeterministic(request.debtorIban + request.creditorIban + request.amountEur) % 1000000).padStart(6, '0')}`;
  const e2eId = request.endToEndId?.trim() || `E2E-${String(hashDeterministic(msgId + request.creditorName) % 100000000).padStart(8, '0')}`;
  const txId = `TX-${String(hashDeterministic(msgId + e2eId)).padStart(10, '0')}`;

  const debtorIbanCheck = validateIban(request.debtorIban);
  const creditorIbanCheck = validateIban(request.creditorIban);
  const debtorBicCheck = validateBic(request.debtorBic);
  const creditorBicCheck = validateBic(request.creditorBic);

  const watchlistHits: SanctionsMatch[] = [];
  const dHit = screenEntityName(request.debtorName);
  if (dHit) watchlistHits.push(dHit);
  const cHit = screenEntityName(request.creditorName);
  if (cHit) watchlistHits.push(cHit);

  const inlineAmlScore = watchlistHits.length > 0
    ? round1(Math.min(100, 72 + Math.max(...watchlistHits.map((h) => h.compositeScore)) * 28))
    : request.amountEur >= 8500 && request.amountEur < 10000 ? 34.5 : 8.2;

  const amlTier: ClearPaymentResponse['amlTier'] =
    inlineAmlScore >= 75 ? 'QUARANTINED' :
    inlineAmlScore >= 50 ? 'HIGH_RISK' :
    inlineAmlScore >= 25 ? 'REVIEW' : 'CLEAR';

  let status: ClearPaymentResponse['pacs002Status'] = 'ACSC';
  let reasonCode: string | null = null;
  let reasonDesc: string | null = null;

  if (currency !== 'EUR') {
    status = 'RJCT';
    reasonCode = 'AC03';
    reasonDesc = 'EPC SCT Inst mandates EUR settlement currency only.';
  } else if (!debtorIbanCheck.isValid || !creditorIbanCheck.isValid) {
    status = 'RJCT';
    reasonCode = 'AC01';
    reasonDesc = !debtorIbanCheck.isValid
      ? `Debtor IBAN failed ISO 13616 Mod-97 verification: ${debtorIbanCheck.errorMessage}`
      : `Creditor IBAN failed ISO 13616 Mod-97 verification: ${creditorIbanCheck.errorMessage}`;
  } else if (!debtorBicCheck.isValid || !creditorBicCheck.isValid) {
    status = 'RJCT';
    reasonCode = 'RC01';
    reasonDesc = 'Originating or beneficiary BIC failed ISO 9362 verification.';
  } else if (request.amountEur <= 0) {
    status = 'RJCT';
    reasonCode = 'AM09';
    reasonDesc = 'Interbank settlement amount must be strictly positive.';
  } else if (enforceLimit && request.amountEur > SCT_INST_MAX_AMOUNT_EUR) {
    status = 'RJCT';
    reasonCode = 'AM02';
    reasonDesc = `Amount EUR ${request.amountEur.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} exceeds EPC SCT Inst single-transfer ceiling (EUR 100,000.00).`;
  } else if (watchlistHits.length > 0) {
    status = 'RJCT';
    reasonCode = 'RR04';
    reasonDesc = `Regulatory AML/Sanctions quarantine: fuzzy hit against ${watchlistHits[0].watchlistSource} (${watchlistHits[0].matchedEntity}).`;
  } else if (request.availableLiquidityEur != null && request.amountEur > request.availableLiquidityEur) {
    status = 'RJCT';
    reasonCode = 'AM04';
    reasonDesc = 'Insufficient prefunded TARGET2/TIPS instant settlement liquidity.';
  }

  const jitter = (hashDeterministic(msgId) % 100) / 100;
  const s1 = round1((124 + jitter * 28) * Math.sqrt(loadFactor));
  const s2 = round1((102 + (1 - jitter) * 24) * Math.sqrt(loadFactor));
  const s3 = round1((228 + jitter * 54 + (watchlistHits.length > 0 ? 115 : 0)) * loadFactor);
  const s4 = round1((385 + jitter * 86) * loadFactor);
  const s5 = round1((215 + (1 - jitter) * 48) * Math.sqrt(loadFactor));

  const failedAtSchema = reasonCode !== null && ['AC01', 'RC01', 'AC03', 'AM02', 'AM09'].includes(reasonCode);
  const failedAtAml = reasonCode === 'RR04';
  const failedAtTips = reasonCode === 'AM04';

  const waterfall: LatencyStage[] = [];
  let cumulative = 0;

  cumulative = round1(cumulative + s1);
  waterfall.push({ stageKey: 'originator_psp', label: 'Originator PSP (IBAN Mod-97 & BIC)', durationMs: s1, cumulativeMs: cumulative, status: failedAtSchema ? 'REJECTED' : 'PASS' });

  cumulative = round1(cumulative + s2);
  waterfall.push({ stageKey: 'iso_pacs008', label: 'ISO 20022 pacs.008 Schema Parse', durationMs: s2, cumulativeMs: cumulative, status: failedAtSchema ? 'ABORTED' : 'PASS' });

  if (!failedAtSchema) {
    cumulative = round1(cumulative + s3);
    waterfall.push({ stageKey: 'aml_sanctions', label: 'Real-Time OFAC/EU Sanctions & Graph', durationMs: s3, cumulativeMs: cumulative, status: failedAtAml ? 'QUARANTINED' : 'PASS' });
  } else {
    waterfall.push({ stageKey: 'aml_sanctions', label: 'Real-Time OFAC/EU Sanctions & Graph', durationMs: 0, cumulativeMs: cumulative, status: 'SKIPPED' });
  }

  if (!failedAtSchema && !failedAtAml) {
    cumulative = round1(cumulative + s4);
    waterfall.push({ stageKey: 'tips_rtgs', label: 'ECB TIPS RTGS Atomic Settlement', durationMs: s4, cumulativeMs: cumulative, status: failedAtTips ? 'INSUFFICIENT_LIQ' : 'PASS' });
  } else {
    waterfall.push({ stageKey: 'tips_rtgs', label: 'ECB TIPS RTGS Atomic Settlement', durationMs: 0, cumulativeMs: cumulative, status: 'SKIPPED' });
  }

  if (status === 'ACSC') {
    cumulative = round1(cumulative + s5);
    waterfall.push({ stageKey: 'beneficiary_credit', label: 'Beneficiary Credit & pacs.002 ACSC', durationMs: s5, cumulativeMs: cumulative, status: 'SETTLED' });
  } else {
    cumulative = round1(cumulative + 32.0);
    waterfall.push({ stageKey: 'beneficiary_credit', label: 'Beneficiary Credit & pacs.002 RJCT', durationMs: 32.0, cumulativeMs: cumulative, status: 'RJCT_SENT' });
  }

  if (cumulative > HARD_EPC_LIMIT_MS && status === 'ACSC') {
    status = 'RJCT';
    reasonCode = 'TM01';
    reasonDesc = 'Exceeded EPC SCT Inst 10-second maximum clearing timeout.';
  }

  return {
    messageId: msgId,
    endToEndId: e2eId,
    transactionId: txId,
    pacs002Status: status,
    isoReasonCode: reasonCode,
    isoReasonDescription: reasonDesc,
    amountEur: round2(request.amountEur),
    currency,
    totalLatencyMs: cumulative,
    targetSlaMs: TARGET_SLA_MS,
    hardEpcLimitMs: HARD_EPC_LIMIT_MS,
    meetsTargetSla: cumulative < TARGET_SLA_MS,
    meetsHardEpcLimit: cumulative < HARD_EPC_LIMIT_MS,
    debtorIbanCheck,
    creditorIbanCheck,
    debtorBicCheck,
    creditorBicCheck,
    inlineAmlScore,
    amlTier,
    watchlistHits,
    latencyWaterfall: waterfall,
    settledTimestampUtc: new Date().toISOString()
  };
}

function canonicalBic(raw: string): string {
  const norm = normalizeCode(raw);
  return norm.length === 8 ? norm + 'XXX' : norm;
}

export function solveMultilateralNetting(obligationsRaw: readonly NettingObligation[]): NetLiquidityResponse {
  const obligations = obligationsRaw.filter(
    (o) => o.amountEur > 0 && canonicalBic(o.debtorBic) !== canonicalBic(o.creditorBic)
  );
  if (obligations.length === 0) {
    return {
      obligationCount: 0,
      activeBankCount: 0,
      grossLiquidityRequiredEur: 0,
      bilateralNetLiquidityRequiredEur: 0,
      multilateralNetLiquidityRequiredEur: 0,
      liquiditySavedVsGrossEur: 0,
      multilateralSavingsPct: 0,
      bilateralSavingsPct: 0,
      zeroSumInvariantResidualEur: 0,
      zeroSumVerified: true,
      bankPositions: [],
      eliminatedLoops: []
    };
  }

  const grossOut = new Map<string, number>();
  const grossIn = new Map<string, number>();
  const directed = new Map<string, number>();
  const banks = new Set<string>();

  for (const ob of obligations) {
    const from = canonicalBic(ob.debtorBic);
    const to = canonicalBic(ob.creditorBic);
    const amt = round2(ob.amountEur);
    banks.add(from);
    banks.add(to);
    grossOut.set(from, (grossOut.get(from) ?? 0) + amt);
    grossIn.set(to, (grossIn.get(to) ?? 0) + amt);
    const key = `${from}|${to}`;
    directed.set(key, (directed.get(key) ?? 0) + amt);
  }

  const sortedBanks = Array.from(banks).sort();
  const bilateralOutPerBank = new Map<string, number>();
  for (let i = 0; i < sortedBanks.length; i++) {
    for (let j = i + 1; j < sortedBanks.length; j++) {
      const a = sortedBanks[i];
      const b = sortedBanks[j];
      const ab = directed.get(`${a}|${b}`) ?? 0;
      const ba = directed.get(`${b}|${a}`) ?? 0;
      if (ab > ba) {
        bilateralOutPerBank.set(a, (bilateralOutPerBank.get(a) ?? 0) + (ab - ba));
      } else if (ba > ab) {
        bilateralOutPerBank.set(b, (bilateralOutPerBank.get(b) ?? 0) + (ba - ab));
      }
    }
  }

  const grossTotal = round2(obligations.reduce((s, o) => s + round2(o.amountEur), 0));
  const bilateralTotal = round2(Array.from(bilateralOutPerBank.values()).reduce((s, v) => s + v, 0));

  const bankPositions: BankNetPosition[] = [];
  let multilateralLiq = 0;
  let netSumCheck = 0;

  for (const bic of sortedBanks) {
    const outAmt = round2(grossOut.get(bic) ?? 0);
    const inAmt = round2(grossIn.get(bic) ?? 0);
    const bilateralOut = round2(bilateralOutPerBank.get(bic) ?? 0);
    const multiNet = round2(inAmt - outAmt);
    netSumCheck += multiNet;

    const multiLiqNeeded = multiNet < 0 ? Math.abs(multiNet) : 0;
    multilateralLiq += multiLiqNeeded;

    const liqFreed = round2(Math.max(0, outAmt - multiLiqNeeded));
    const savingsPct = outAmt > 0 ? round2((liqFreed / outAmt) * 100) : 0;
    const settlementRole: BankNetPosition['settlementRole'] =
      multiNet < 0 ? 'NET_PAYER' : multiNet > 0 ? 'NET_RECEIVER' : 'BALANCED';

    const info = lookupBank(bic);
    bankPositions.push({
      bic,
      bankName: info ? info.name : `SEPA Participant ${bic.slice(0, 4)}`,
      countryCode: info ? info.countryCode : bic.slice(4, 6),
      grossOutflowEur: outAmt,
      grossInflowEur: inAmt,
      bilateralNetOutflowEur: bilateralOut,
      multilateralNetPositionEur: multiNet,
      multilateralLiquidityNeededEur: multiLiqNeeded,
      liquidityFreedEur: liqFreed,
      liquiditySavingsPct: savingsPct,
      settlementRole
    });
  }

  multilateralLiq = round2(multilateralLiq);
  const savedVsGross = round2(grossTotal - multilateralLiq);
  const multilateralSavingsPct = grossTotal > 0 ? round2((savedVsGross / grossTotal) * 100) : 0;
  const bilateralSavingsPct = grossTotal > 0 ? round2(((grossTotal - bilateralTotal) / grossTotal) * 100) : 0;

  // Extract offsetting loops (2-bank & 3-bank)
  const residual = new Map(directed);
  const eliminatedLoops: OffsettingLoop[] = [];

  for (let i = 0; i < sortedBanks.length; i++) {
    for (let j = i + 1; j < sortedBanks.length; j++) {
      const a = sortedBanks[i];
      const b = sortedBanks[j];
      const ab = residual.get(`${a}|${b}`) ?? 0;
      const ba = residual.get(`${b}|${a}`) ?? 0;
      const minFlow = Math.min(ab, ba);
      if (minFlow >= 10000) {
        residual.set(`${a}|${b}`, ab - minFlow);
        residual.set(`${b}|${a}`, ba - minFlow);
        eliminatedLoops.push({ bankCycle: [a, b, a], eliminatedFlowEur: round2(minFlow) });
      }
    }
  }

  for (let i = 0; i < sortedBanks.length; i++) {
    for (let j = 0; j < sortedBanks.length; j++) {
      if (j === i) continue;
      for (let k = 0; k < sortedBanks.length; k++) {
        if (k === i || k === j) continue;
        const a = sortedBanks[i];
        const b = sortedBanks[j];
        const c = sortedBanks[k];
        const ab = residual.get(`${a}|${b}`) ?? 0;
        const bc = residual.get(`${b}|${c}`) ?? 0;
        const ca = residual.get(`${c}|${a}`) ?? 0;
        const minFlow = Math.min(ab, bc, ca);
        if (minFlow >= 10000) {
          residual.set(`${a}|${b}`, ab - minFlow);
          residual.set(`${b}|${c}`, bc - minFlow);
          residual.set(`${c}|${a}`, ca - minFlow);
          eliminatedLoops.push({ bankCycle: [a, b, c, a], eliminatedFlowEur: round2(minFlow) });
        }
      }
    }
  }

  return {
    obligationCount: obligations.length,
    activeBankCount: sortedBanks.length,
    grossLiquidityRequiredEur: grossTotal,
    bilateralNetLiquidityRequiredEur: bilateralTotal,
    multilateralNetLiquidityRequiredEur: multilateralLiq,
    liquiditySavedVsGrossEur: savedVsGross,
    multilateralSavingsPct,
    bilateralSavingsPct,
    zeroSumInvariantResidualEur: round2(netSumCheck),
    zeroSumVerified: Math.abs(netSumCheck) < 0.01,
    bankPositions: bankPositions.sort((a, b) => b.grossOutflowEur - a.grossOutflowEur),
    eliminatedLoops: eliminatedLoops.sort((a, b) => b.eliminatedFlowEur - a.eliminatedFlowEur).slice(0, 12)
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function deterministicHexDigest(input: string): string {
  // Deterministic 64-hex fingerprint (sync twin for UI & Vitest; browser WebCrypto available too)
  const parts: string[] = [];
  for (let round = 0; round < 8; round++) {
    let h = (0x811c9dc5 ^ (round * 0x9e3779b9)) >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    parts.push(h.toString(16).padStart(8, '0'));
  }
  return parts.join('');
}

export function exportIso20022Bundle(
  accountOwnerBic: string,
  accountOwnerIban: string,
  openingBalanceEur: number,
  payments: readonly ClearPaymentRequest[],
  messageId?: string,
  statementId?: string
): ExportIsoXmlResponse {
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const todayDate = nowIso.slice(0, 10);
  const compactTs = nowIso.replace(/[-:TZ]/g, '');

  const msgId = messageId?.trim() || `PACS008-TIPS-${compactTs}`;
  const stmtId = statementId?.trim() || `CAMT053-ECB-${compactTs}`;
  const ctrlSum = round2(payments.reduce((s, p) => s + Math.max(0, round2(p.amountEur)), 0));
  const ownerIban = normalizeCode(accountOwnerIban);
  const ownerBic = normalizeCode(accountOwnerBic);

  const txXmlBlocks = payments.map((p, i) => {
    const idx = String(i + 1).padStart(4, '0');
    const e2e = p.endToEndId?.trim() || `E2E-SEPA-${idx}`;
    const dbtrIban = normalizeCode(p.debtorIban);
    const cdtrIban = normalizeCode(p.creditorIban);
    const dbtrBic = normalizeCode(p.debtorBic);
    const cdtrBic = normalizeCode(p.creditorBic);
    const rmt = p.remittanceInfo?.trim() || 'SEPA Instant Settlement';

    return [
      '    <CdtTrfTxInf>',
      '      <PmtId>',
      `        <InstrId>INSTR-${idx}</InstrId>`,
      `        <EndToEndId>${escapeXml(e2e)}</EndToEndId>`,
      `        <TxId>TX-TIPS-${idx}</TxId>`,
      '      </PmtId>',
      '      <PmtTpInf>',
      '        <SvcLvl><Cd>SEPA</Cd></SvcLvl>',
      '        <LclInstrm><Cd>INST</Cd></LclInstrm>',
      '      </PmtTpInf>',
      `      <IntrBkSttlmAmt Ccy="EUR">${round2(p.amountEur).toFixed(2)}</IntrBkSttlmAmt>`,
      `      <IntrBkSttlmDt>${todayDate}</IntrBkSttlmDt>`,
      '      <ChrgBr>SLEV</ChrgBr>',
      `      <Dbtr><Nm>${escapeXml(p.debtorName.trim())}</Nm></Dbtr>`,
      `      <DbtrAcct><Id><IBAN>${escapeXml(dbtrIban)}</IBAN></Id></DbtrAcct>`,
      `      <DbtrAgt><FinInstnId><BICFI>${escapeXml(dbtrBic)}</BICFI></FinInstnId></DbtrAgt>`,
      `      <CdtrAgt><FinInstnId><BICFI>${escapeXml(cdtrBic)}</BICFI></FinInstnId></CdtrAgt>`,
      `      <Cdtr><Nm>${escapeXml(p.creditorName.trim())}</Nm></Cdtr>`,
      `      <CdtrAcct><Id><IBAN>${escapeXml(cdtrIban)}</IBAN></Id></CdtrAcct>`,
      `      <RmtInf><Ustrd>${escapeXml(rmt)}</Ustrd></RmtInf>`,
      '    </CdtTrfTxInf>'
    ].join('\n');
  });

  const pacs008Xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<Document xmlns="${PACS008_NAMESPACE}">`,
    '  <FIToFICstmrCdtTrf>',
    '    <GrpHdr>',
    `      <MsgId>${escapeXml(msgId)}</MsgId>`,
    `      <CreDtTm>${nowIso}</CreDtTm>`,
    `      <NbOfTxs>${payments.length}</NbOfTxs>`,
    `      <CtrlSum>${ctrlSum.toFixed(2)}</CtrlSum>`,
    '      <SttlmInf>',
    '        <SttlmMtd>CLRG</SttlmMtd>',
    '        <ClrSys><Cd>TGT</Cd></ClrSys>',
    '      </SttlmInf>',
    '    </GrpHdr>',
    ...txXmlBlocks,
    '  </FIToFICstmrCdtTrf>',
    '</Document>'
  ].join('\n');

  let netDelta = 0;
  const ntryBlocks = payments.map((p, i) => {
    const idx = String(i + 1).padStart(4, '0');
    const dbtrIban = normalizeCode(p.debtorIban);
    const cdtrIban = normalizeCode(p.creditorIban);
    const isCredit = cdtrIban === ownerIban && dbtrIban !== ownerIban;
    const ind = isCredit ? 'CRDT' : 'DBIT';
    const amt = round2(p.amountEur);
    netDelta += isCredit ? amt : -amt;
    const e2e = p.endToEndId?.trim() || `E2E-SEPA-${idx}`;
    const rmt = p.remittanceInfo?.trim() || 'SEPA Instant Settlement';

    return [
      '      <Ntry>',
      `        <NtryRef>NTRY-${idx}</NtryRef>`,
      `        <Amt Ccy="EUR">${amt.toFixed(2)}</Amt>`,
      `        <CdtDbtInd>${ind}</CdtDbtInd>`,
      '        <Sts><Cd>BOOK</Cd></Sts>',
      `        <BookgDt><Dt>${todayDate}</Dt></BookgDt>`,
      `        <ValDt><Dt>${todayDate}</Dt></ValDt>`,
      '        <BkTxCd>',
      '          <Domn>',
      '            <Cd>PMNT</Cd>',
      `            <Fmly><Cd>${isCredit ? 'RCDT' : 'ICDT'}</Cd><SubFmlyCd>ESCT</SubFmlyCd></Fmly>`,
      '          </Domn>',
      '        </BkTxCd>',
      '        <NtryDtls>',
      '          <TxDtls>',
      `            <Refs><EndToEndId>${escapeXml(e2e)}</EndToEndId></Refs>`,
      `            <RmtInf><Ustrd>${escapeXml(rmt)}</Ustrd></RmtInf>`,
      '          </TxDtls>',
      '        </NtryDtls>',
      '      </Ntry>'
    ].join('\n');
  });

  const opening = round2(openingBalanceEur);
  const closing = round2(opening + netDelta);

  const camt053Xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<Document xmlns="${CAMT053_NAMESPACE}">`,
    '  <BkToCstmrStmt>',
    '    <GrpHdr>',
    `      <MsgId>${escapeXml(stmtId)}</MsgId>`,
    `      <CreDtTm>${nowIso}</CreDtTm>`,
    '    </GrpHdr>',
    '    <Stmt>',
    `      <Id>${escapeXml(stmtId)}</Id>`,
    '      <ElctrncSeqNb>1</ElctrncSeqNb>',
    `      <CreDtTm>${nowIso}</CreDtTm>`,
    '      <Acct>',
    `        <Id><IBAN>${escapeXml(ownerIban)}</IBAN></Id>`,
    '        <Ccy>EUR</Ccy>',
    `        <Svcr><FinInstnId><BICFI>${escapeXml(ownerBic)}</BICFI></FinInstnId></Svcr>`,
    '      </Acct>',
    '      <Bal>',
    '        <Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp>',
    `        <Amt Ccy="EUR">${Math.abs(opening).toFixed(2)}</Amt>`,
    `        <CdtDbtInd>${opening >= 0 ? 'CRDT' : 'DBIT'}</CdtDbtInd>`,
    `        <Dt><Dt>${todayDate}</Dt></Dt>`,
    '      </Bal>',
    '      <Bal>',
    '        <Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp>',
    `        <Amt Ccy="EUR">${Math.abs(closing).toFixed(2)}</Amt>`,
    `        <CdtDbtInd>${closing >= 0 ? 'CRDT' : 'DBIT'}</CdtDbtInd>`,
    `        <Dt><Dt>${todayDate}</Dt></Dt>`,
    '      </Bal>',
    ...ntryBlocks,
    '    </Stmt>',
    '  </BkToCstmrStmt>',
    '</Document>'
  ].join('\n');

  return {
    pacs008MessageId: msgId,
    camt053StatementId: stmtId,
    pacs008Schema: PACS008_NAMESPACE,
    camt053Schema: CAMT053_NAMESPACE,
    transactionCount: payments.length,
    controlSumEur: ctrlSum,
    openingBalanceEur: opening,
    closingBalanceEur: closing,
    pacs008Xml,
    camt053Xml,
    pacs008Sha256: deterministicHexDigest(pacs008Xml),
    generatedAtUtc: nowIso
  };
}
