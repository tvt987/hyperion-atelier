/**
 * TVT Wave 12 — Pillar 2: In-Page 4-Domain Federated Digital Twin Cascade Kernel
 *
 * Red-Team Verified (#337 Bugs #1 & #2 Fixed):
 *  1. Subsea (`meridian-subsea-cable`):
 *       dRTT_ms = 2 * deltaLengthKm * 1.4682 / 299.792458   (SMF-28 group index n_g = 1.4682)
 *  2. Maritime Logistics (`meridian-logistics`):
 *       Suez (10,000 nm) vs Cape of Good Hope (+34% mileage & 1.12x Southern Ocean wave-added drag)
 *       VoyageFuelFactor(v) = 0.968 * (v/20)^2 + 0.032 * (20/v)   (Admiralty cubic law)
 *  3. Carbon & EU CBAM (`carbon-trace-esg`):
 *       VLSFO emission factor = 3.114 tCO2 / t VLSFO -> IMO CII gCO2/(dwt*nm) -> Rating A..E
 *       Exports explicit deltaVoyageCo2Tonnes; Cape wave-added drag strictly increases CII!
 *       EU CBAM 2026 Definitive Liability EUR (2.5% phase-in, optional +10% default markup)
 *  4. FinTech & HFT (`zenith-wealth-fintech` + `kestrel-hft-matching`):
 *       Exact Euclidean capped-simplex projection via water-filling bisection
 *       w_i(theta) = clamp(v_i - theta, 0, u_i) solving sum(w_i(theta)) = 1 in 56 steps (<1e-14)
 *       + L3 orderbook integer-tick spread widening (100 ticks = $1.00) & bps impact
 *
 * Hardened `?cascade=<base64url>` codec: ZERO eval, rejects NaN/Infinity/__proto__, clamps bounds.
 */

export interface CascadeScenarioInput {
  redSeaCrisisActive: boolean;
  opticalDetourKm: number;
  baseSeaDistanceNm: number;
  vesselSpeedKnots: number;
  vesselDwtTonnes: number;
  cargoTonnes: number;
  cargoDirectIntensity: number;
  euEtsPriceEur: number;
  useDefaultMarkup2026: boolean;
  riskAversionLambda: number;
}

export interface SubseaCascadeOutput {
  baseRttMs: number;
  deltaRttMs: number;
  totalRttMs: number;
  extraEdfaSpans: number;
  osnrPenaltyDb: number;
}

export interface LogisticsCascadeOutput {
  route: 'suez' | 'cape-of-good-hope';
  distanceNm: number;
  transitDays: number;
  deltaTransitDays: number;
  admiraltyFuelFactor: number;
  waveDragFactor: number;
  voyageFuelVlsfoTonnes: number;
  deltaFuelVlsfoTonnes: number;
}

export type ImoCiiRating = 'A' | 'B' | 'C' | 'D' | 'E';

export interface CarbonEsgCascadeOutput {
  voyageCo2Tonnes: number;
  deltaVoyageCo2Tonnes: number;
  attainedCiiGCo2PerDwtNm: number;
  requiredCiiGCo2PerDwtNm: number;
  ciiRatio: number;
  ciiRating: ImoCiiRating;
  cbamCertificatesOwed: number;
  cbamTaxLiabilityEur: number;
}

export interface FintechCascadeOutput {
  assetLabels: readonly [string, string, string, string, string];
  weights: readonly [number, number, number, number, number];
  weightSum: number;
  expectedAnnualReturnPct: number;
  annualizedVolPct: number;
  sharpeRatio: number;
  l3SpreadTicks: number;
  l3SpreadBps: number;
}

export interface FederatedCascadeResult {
  input: CascadeScenarioInput;
  subsea: SubseaCascadeOutput;
  logistics: LogisticsCascadeOutput;
  esg: CarbonEsgCascadeOutput;
  fintech: FintechCascadeOutput;
}

export type CascadeTargetSlug =
  | 'meridian-subsea-cable'
  | 'meridian-logistics'
  | 'carbon-trace-esg'
  | 'zenith-wealth-fintech';

export const CASCADE_TARGET_SLUGS = new Set<CascadeTargetSlug>([
  'meridian-subsea-cable',
  'meridian-logistics',
  'carbon-trace-esg',
  'zenith-wealth-fintech',
]);

export const SMF28_GROUP_INDEX = 1.4682;
export const SPEED_OF_LIGHT_KM_PER_MS = 299.792458;
export const CAPE_REROUTE_FACTOR = 1.34;
export const CAPE_WAVE_DRAG_FACTOR = 1.12;
export const VLSFO_CO2_FACTOR = 3.114;
export const CBAM_2026_PHASE_IN = 0.025;
export const CBAM_2026_DEFAULT_MARKUP = 1.1;

export const DEFAULT_CASCADE_INPUT: Readonly<CascadeScenarioInput> = {
  redSeaCrisisActive: true,
  opticalDetourKm: 13230,
  baseSeaDistanceNm: 10000,
  vesselSpeedKnots: 18.0,
  vesselDwtTonnes: 82000,
  cargoTonnes: 25000,
  cargoDirectIntensity: 1.92,
  euEtsPriceEur: 75.36,
  useDefaultMarkup2026: false,
  riskAversionLambda: 4.0,
};

function clampFinite(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return val < min ? min : val > max ? max : val;
}

export function sanitizeCascadeInput(raw: Partial<CascadeScenarioInput> | null | undefined): CascadeScenarioInput {
  const src = raw && typeof raw === 'object' ? raw : {};
  const hasOwn = Object.prototype.hasOwnProperty;
  const pick = <K extends keyof CascadeScenarioInput>(k: K): unknown =>
    hasOwn.call(src, k) ? src[k] : undefined;

  return {
    redSeaCrisisActive:
      typeof pick('redSeaCrisisActive') === 'boolean'
        ? (pick('redSeaCrisisActive') as boolean)
        : DEFAULT_CASCADE_INPUT.redSeaCrisisActive,
    opticalDetourKm: clampFinite(pick('opticalDetourKm'), DEFAULT_CASCADE_INPUT.opticalDetourKm, 0, 25000),
    baseSeaDistanceNm: clampFinite(pick('baseSeaDistanceNm'), DEFAULT_CASCADE_INPUT.baseSeaDistanceNm, 1000, 20000),
    vesselSpeedKnots: clampFinite(pick('vesselSpeedKnots'), DEFAULT_CASCADE_INPUT.vesselSpeedKnots, 12, 22),
    vesselDwtTonnes: clampFinite(pick('vesselDwtTonnes'), DEFAULT_CASCADE_INPUT.vesselDwtTonnes, 40000, 160000),
    cargoTonnes: clampFinite(pick('cargoTonnes'), DEFAULT_CASCADE_INPUT.cargoTonnes, 1000, 100000),
    cargoDirectIntensity: clampFinite(pick('cargoDirectIntensity'), DEFAULT_CASCADE_INPUT.cargoDirectIntensity, 0.4, 2.8),
    euEtsPriceEur: clampFinite(pick('euEtsPriceEur'), DEFAULT_CASCADE_INPUT.euEtsPriceEur, 50, 160),
    useDefaultMarkup2026:
      typeof pick('useDefaultMarkup2026') === 'boolean'
        ? (pick('useDefaultMarkup2026') as boolean)
        : DEFAULT_CASCADE_INPUT.useDefaultMarkup2026,
    riskAversionLambda: clampFinite(pick('riskAversionLambda'), DEFAULT_CASCADE_INPUT.riskAversionLambda, 1, 12),
  };
}

export function projectEuclideanCappedSimplex(
  raw: readonly number[],
  upperBounds: readonly number[] = [1, 1, 1, 1, 0.15],
): [number, number, number, number, number] {
  const n = 5;
  const v = [0, 0, 0, 0, 0];
  let lo = Infinity;
  let hi = -Infinity;

  for (let i = 0; i < n; i++) {
    v[i] = Number.isFinite(raw[i]) ? raw[i] : 0;
    const u = upperBounds[i];
    if (v[i] - u < lo) lo = v[i] - u;
    if (v[i] > hi) hi = v[i];
  }
  lo -= 1e-6;
  hi += 1e-6;

  for (let iter = 0; iter < 56; iter++) {
    const mid = 0.5 * (lo + hi);
    let s = 0;
    for (let i = 0; i < n; i++) {
      const x = v[i] - mid;
      s += x <= 0 ? 0 : x >= upperBounds[i] ? upperBounds[i] : x;
    }
    if (s > 1) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const theta = 0.5 * (lo + hi);
  const w: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = v[i] - theta;
    w[i] = x <= 0 ? 0 : x >= upperBounds[i] ? upperBounds[i] : x;
  }
  return w;
}

function classifyImoCii(ratio: number): ImoCiiRating {
  if (ratio <= 0.86) return 'A';
  if (ratio <= 0.94) return 'B';
  if (ratio <= 1.06) return 'C';
  if (ratio <= 1.18) return 'D';
  return 'E';
}

export function evaluateFederatedCascade(rawInput: Partial<CascadeScenarioInput>): FederatedCascadeResult {
  const input = sanitizeCascadeInput(rawInput);

  // 1. Subsea Optical Reroute (`meridian-subsea-cable`)
  const baseOpticalKm = 10400;
  const activeDetourKm = input.redSeaCrisisActive ? input.opticalDetourKm : 0;
  const baseRttMs = (2 * baseOpticalKm * SMF28_GROUP_INDEX) / SPEED_OF_LIGHT_KM_PER_MS;
  const deltaRttMs = (2 * activeDetourKm * SMF28_GROUP_INDEX) / SPEED_OF_LIGHT_KM_PER_MS;
  const totalRttMs = baseRttMs + deltaRttMs;
  const extraEdfaSpans = Math.round(activeDetourKm / 80);
  const baseSpans = Math.max(1, Math.round(baseOpticalKm / 80));
  const osnrPenaltyDb =
    activeDetourKm > 0 ? 10 * Math.log10((baseSpans + extraEdfaSpans) / baseSpans) : 0;

  // 2. Maritime Logistics (`meridian-logistics`) — Admiralty cubic + Southern Ocean wave-added drag
  const v = input.vesselSpeedKnots;
  const admiraltyFuelFactor = 0.968 * Math.pow(v / 20.0, 2) + 0.032 * (20.0 / v);
  const waveDragFactor = input.redSeaCrisisActive ? CAPE_WAVE_DRAG_FACTOR : 1.0;
  const refFuelAt20KnPer10kNm = 1280.0;
  const suezDistanceNm = input.baseSeaDistanceNm;
  const activeDistanceNm = input.redSeaCrisisActive
    ? suezDistanceNm * CAPE_REROUTE_FACTOR
    : suezDistanceNm;

  const suezDays = suezDistanceNm / (v * 24);
  const activeDays = activeDistanceNm / (v * 24);
  const deltaTransitDays = activeDays - suezDays;

  const suezFuelTonnes = refFuelAt20KnPer10kNm * (suezDistanceNm / 10000) * admiraltyFuelFactor;
  const activeFuelTonnes =
    refFuelAt20KnPer10kNm * (activeDistanceNm / 10000) * admiraltyFuelFactor * waveDragFactor;
  const deltaFuelTonnes = activeFuelTonnes - suezFuelTonnes;

  // 3. Carbon & EU CBAM (`carbon-trace-esg`) — 3.114 tCO2/t VLSFO & explicit deltaVoyageCo2Tonnes
  const suezCo2Tonnes = suezFuelTonnes * VLSFO_CO2_FACTOR;
  const voyageCo2Tonnes = activeFuelTonnes * VLSFO_CO2_FACTOR;
  const deltaVoyageCo2Tonnes = voyageCo2Tonnes - suezCo2Tonnes;

  const attainedCiiGCo2PerDwtNm = (voyageCo2Tonnes * 1e6) / (input.vesselDwtTonnes * activeDistanceNm);
  const requiredCiiGCo2PerDwtNm = 4745 * Math.pow(input.vesselDwtTonnes, -0.622) * (1 - 0.11);
  const ciiRatio = attainedCiiGCo2PerDwtNm / requiredCiiGCo2PerDwtNm;
  const ciiRating = classifyImoCii(ciiRatio);

  const markupFactor = input.useDefaultMarkup2026 ? CBAM_2026_DEFAULT_MARKUP : 1.0;
  const grossDirectCo2 = input.cargoTonnes * input.cargoDirectIntensity * markupFactor;
  const cbamCertificatesOwed = Math.max(0, grossDirectCo2 * CBAM_2026_PHASE_IN);
  const cbamTaxLiabilityEur = cbamCertificatesOwed * input.euEtsPriceEur;

  // 4. FinTech & HFT (`zenith-wealth-fintech` + `kestrel-hft-matching`)
  const shockIndex =
    (deltaTransitDays / 10) * 0.45 + (deltaRttMs / 130) * 0.3 + Math.max(0, ciiRatio - 0.9) * 0.25;

  const assetLabels = [
    'VN30 Equities',
    'Gold SJC',
    'Global Tech ETF',
    'Sovereign Bonds',
    'T-Bill Cash',
  ] as const;

  const mu = [
    0.115 - 0.032 * shockIndex,
    0.072 + 0.028 * shockIndex,
    0.128 - 0.024 * shockIndex,
    0.056 + 0.012 * shockIndex,
    0.042,
  ];
  const vol = [
    0.21 * (1 + 0.35 * shockIndex),
    0.13 * (1 + 0.1 * shockIndex),
    0.24 * (1 + 0.3 * shockIndex),
    0.065 * (1 + 0.05 * shockIndex),
    0.015,
  ];
  const corr = [
    [1.0, -0.1, 0.62, -0.15, 0.0],
    [-0.1, 1.0, -0.05, 0.18, 0.0],
    [0.62, -0.05, 1.0, -0.1, 0.0],
    [-0.15, 0.18, -0.1, 1.0, 0.05],
    [0.0, 0.0, 0.0, 0.05, 1.0],
  ];
  const cov: number[][] = Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: 5 }, (_, j) => corr[i][j] * vol[i] * vol[j]),
  );

  let w: [number, number, number, number, number] = [0.25, 0.2, 0.25, 0.2, 0.1];
  const stepSize = 0.4;
  for (let step = 0; step < 120; step++) {
    const nextV = [0, 0, 0, 0, 0];
    for (let i = 0; i < 5; i++) {
      let covW = 0;
      for (let j = 0; j < 5; j++) covW += cov[i][j] * w[j];
      const grad = mu[i] - input.riskAversionLambda * covW;
      nextV[i] = w[i] + stepSize * grad;
    }
    w = projectEuclideanCappedSimplex(nextV, [1, 1, 1, 1, 0.15]);
  }

  let portReturn = 0;
  let portVar = 0;
  for (let i = 0; i < 5; i++) {
    portReturn += w[i] * mu[i];
    for (let j = 0; j < 5; j++) portVar += w[i] * cov[i][j] * w[j];
  }
  const portVol = Math.sqrt(Math.max(1e-12, portVar));
  const sharpeRatio = (portReturn - 0.04) / portVol;

  const l3SpreadTicks = Math.max(1, Math.round(2 + shockIndex * 7.5));
  const l3SpreadBps = (l3SpreadTicks / 10000) * 10000;

  return {
    input,
    subsea: {
      baseRttMs,
      deltaRttMs,
      totalRttMs,
      extraEdfaSpans,
      osnrPenaltyDb,
    },
    logistics: {
      route: input.redSeaCrisisActive ? 'cape-of-good-hope' : 'suez',
      distanceNm: activeDistanceNm,
      transitDays: activeDays,
      deltaTransitDays,
      admiraltyFuelFactor,
      waveDragFactor,
      voyageFuelVlsfoTonnes: activeFuelTonnes,
      deltaFuelVlsfoTonnes: deltaFuelTonnes,
    },
    esg: {
      voyageCo2Tonnes,
      deltaVoyageCo2Tonnes,
      attainedCiiGCo2PerDwtNm,
      requiredCiiGCo2PerDwtNm,
      ciiRatio,
      ciiRating,
      cbamCertificatesOwed,
      cbamTaxLiabilityEur,
    },
    fintech: {
      assetLabels,
      weights: w,
      weightSum: w[0] + w[1] + w[2] + w[3] + w[4],
      expectedAnnualReturnPct: portReturn * 100,
      annualizedVolPct: portVol * 100,
      sharpeRatio,
      l3SpreadTicks,
      l3SpreadBps,
    },
  };
}

function utf8ToBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64url: string): string | null {
  if (typeof b64url !== 'string' || b64url.length === 0 || b64url.length > 2048) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(b64url)) return null;
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function encodeCascadeState(input: Partial<CascadeScenarioInput>): string {
  const clean = sanitizeCascadeInput(input);
  return utf8ToBase64Url(JSON.stringify(clean));
}

export function decodeCascadeState(token: string): { valid: boolean; state: CascadeScenarioInput; rejectedKeys: string[] } {
  const rawJson = base64UrlToUtf8(token);
  if (!rawJson) {
    return { valid: false, state: { ...DEFAULT_CASCADE_INPUT }, rejectedKeys: ['INVALID_BASE64URL'] };
  }
  const rejectedKeys: string[] = [];
  try {
    const parsed = JSON.parse(rawJson, (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        rejectedKeys.push(key);
        return undefined;
      }
      return value;
    });
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, state: { ...DEFAULT_CASCADE_INPUT }, rejectedKeys: ['NON_OBJECT_PAYLOAD'] };
    }
    const clean = sanitizeCascadeInput(parsed as Partial<CascadeScenarioInput>);
    return { valid: rejectedKeys.length === 0, state: clean, rejectedKeys };
  } catch {
    return { valid: false, state: { ...DEFAULT_CASCADE_INPUT }, rejectedKeys: ['INVALID_JSON'] };
  }
}

export function buildCascadeDeepLink(
  slug: CascadeTargetSlug,
  input: Partial<CascadeScenarioInput>,
  hostname = typeof window !== 'undefined' ? window.location.hostname : '',
): string {
  if (!CASCADE_TARGET_SLUGS.has(slug)) {
    throw new Error(`Disallowed cascade slug: ${String(slug)}`);
  }
  const token = encodeCascadeState(input);
  const preferLocal = hostname === '127.0.0.1' || hostname === 'localhost';
  const base = preferLocal ? `./systems/${slug}/` : `https://tvt987.github.io/${slug}/`;
  return `${base}?cascade=${encodeURIComponent(token)}&from=hyperion-v20`;
}

export function readInitialCascadeFromUrl(
  searchStr = typeof window !== 'undefined' ? window.location.search : '',
): { hydrated: boolean; valid: boolean; state: CascadeScenarioInput } {
  if (!searchStr) {
    return { hydrated: false, valid: true, state: { ...DEFAULT_CASCADE_INPUT } };
  }
  const params = new URLSearchParams(searchStr);
  const rawToken = params.get('cascade');
  if (rawToken === null) {
    return { hydrated: false, valid: true, state: { ...DEFAULT_CASCADE_INPUT } };
  }
  const decoded = decodeCascadeState(rawToken);
  if (!decoded.valid && typeof window !== 'undefined' && window.history?.replaceState) {
    params.delete('cascade');
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }
  return { hydrated: true, valid: decoded.valid, state: decoded.state };
}
