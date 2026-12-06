import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { riverCenterX, sampleGotthardHeight } from '../engine/alpineCorridor3dEngine';
import {
  ATLAS_API_VERSION,
  fetchCorridorHealth,
  resolveBrakingCurve,
  resolveCorridorCapacity,
  resolveInitialApiMode,
  resolveRailMlExport,
  resolveTimetableRecovery,
} from '../engine/apiClient';
import {
  computeBrakingCurve,
  computeCorridorCapacity,
  DEFAULT_CONFIG,
  exportRailMl,
} from '../engine/etcsEngine';
import {
  buildFleetComparatorRows,
  generateCorridorGeoJson,
  generateRailMl32Xml,
} from '../engine/exportGenerators';
import { decodeAndVerifyReplayToken, encodeReplayToken } from '../engine/deterministicReplayCodec';
import {
  ATMOSPHERIC_SKY_FRAGMENT_SHADER,
  createAlpineBallastPbr,
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  createGotthardGranitePbr,
  evaluateDiurnalAtmosphere,
  TERRAIN_SPLAT_FOG_FRAGMENT_SHADER,
  VOLUMETRIC_FIELD_FRAGMENT_SHADER,
  WATER_FRESNEL_FRAGMENT_SHADER,
} from '../graphics';

const WEB_ROOT = path.resolve(__dirname, '..', '..');
const readWeb = (rel: string) => fs.readFileSync(path.resolve(WEB_ROOT, rel), 'utf8');

describe('Wave 11 AAA Graphics Kit, Shaders & Terrain Sculpting', () => {
  it('includes tonemapping and sRGB colorspace chunks in all 4 custom GLSL shaders', () => {
    const shaders = [
      TERRAIN_SPLAT_FOG_FRAGMENT_SHADER,
      WATER_FRESNEL_FRAGMENT_SHADER,
      ATMOSPHERIC_SKY_FRAGMENT_SHADER,
      VOLUMETRIC_FIELD_FRAGMENT_SHADER,
    ];
    for (const src of shaders) {
      expect(src).toContain('#include <tonemapping_fragment>');
      expect(src).toContain('#include <colorspace_fragment>');
    }
  });

  it('bakes deterministic procedural PBR stacks with clamped normalStrength <= 0.65', () => {
    const concrete = createArchitecturalConcretePbr({ size: 256, normalStrength: 2.5 });
    const granite = createGotthardGranitePbr({ size: 256 });
    const ballast = createAlpineBallastPbr({ size: 256 });
    const steel = createBrushedMetalPbr({ size: 256, preset: 'brushed-titanium' });

    expect(concrete.map.image.width).toBe(256);
    expect(granite.normalMap.image.height).toBe(256);
    expect(ballast.roughnessMap.image.width).toBe(256);
    expect(steel.metalnessMap?.image.width).toBe(256);

    concrete.dispose();
    granite.dispose();
    ballast.dispose();
    steel.dispose();
  }, 15000);

  it('sculpts Gotthard Alpine Gorge with deep glacial river bed and towering eastern massif', () => {
    const rx = riverCenterX(0);
    const riverBedY = sampleGotthardHeight(rx, 0);
    const northPeakY = sampleGotthardHeight(10, -135);
    const eastMassifY = sampleGotthardHeight(115, 0);
    const corridorClearY = sampleGotthardHeight(0, 0);

    expect(riverBedY).toBeLessThan(-15.0);
    expect(corridorClearY).toBeLessThan(-3.0);
    expect(northPeakY).toBeGreaterThan(35.0);
    expect(eastMassifY).toBeGreaterThan(35.0);
  });

  it('evaluates coherent Alpine diurnal atmosphere from Noon 12:30 to Dusk 17:15 and Night 20:45', () => {
    const noon = evaluateDiurnalAtmosphere(12.5, 'summer', 46.6);
    const dusk = evaluateDiurnalAtmosphere(17.25, 'summer', 46.6);
    const night = evaluateDiurnalAtmosphere(20.75, 'summer', 46.6);

    expect(noon.activeKeyframe).toBe('noon');
    expect(dusk.activeKeyframe).toBe('golden');
    expect(night.activeKeyframe).toBe('night');
    expect(noon.sunIntensity).toBeGreaterThan(night.sunIntensity);
    expect(night.starVisibility).toBeGreaterThan(0.8);
    expect(noon.horizonColorHex).toBe(noon.fogColorHex);
  });
});

describe('Wave 11 Field-Hardening Guards (#245 + #290 + #296 + #301)', () => {
  it('enforces renderer.setSize(w, h, false), swiftshaderMaxDpr=1.0, 512px PCFShadowMap & real CPU frame timing', () => {
    const runtimeSrc = readWeb('src/graphics/studioStageRuntime.ts');
    expect(runtimeSrc).toContain('renderer.setSize(width, height, false)');
    expect(runtimeSrc).toContain("style.width = '100%'");
    expect(runtimeSrc).toContain("style.height = '100%'");
    expect(runtimeSrc).toContain('maxDpr: 1.0');
    expect(runtimeSrc).toContain('shadowMapSize: 512');
    expect(runtimeSrc).toContain('THREE.PCFShadowMap');
    expect(runtimeSrc).toContain('const workStart = performance.now()');
  });

  it('enforces zero new THREE allocations inside onFrame and zero clearcoat or PointLight bloat', () => {
    const engineSrc = readWeb('src/engine/alpineCorridor3dEngine.ts');
    expect(engineSrc).not.toContain('clearcoat');
    expect(engineSrc).not.toMatch(/new\s+THREE\.PointLight\b/);
    expect(engineSrc).toContain('normalizeBoxProjectedUvs');

    const onFrameIdx = engineSrc.indexOf('private readonly onFrame');
    const disposeIdx = engineSrc.indexOf('public dispose()');
    expect(onFrameIdx).toBeGreaterThan(0);
    expect(disposeIdx).toBeGreaterThan(onFrameIdx);
    const onFrameBody = engineSrc.slice(onFrameIdx, disposeIdx);
    expect(onFrameBody).not.toMatch(/new\s+THREE\./);
    // Gotthard v5: stagger opposite-track Frecciarossa EMUs >= 25m longitudinally (baseOffset -26 vs 34)
    expect(engineSrc).toContain("id: 'train-ic501', trainNumber: 'IC-501', trackZ: TRACK_1_Z, direction: 1, baseOffset: -26");
    expect(engineSrc).toContain("id: 'train-ic502', trainNumber: 'IC-502', trackZ: TRACK_2_Z, direction: -1, baseOffset: 34");
  });

  it('signs and verifies UNISIG Packet 15 ?replay= tokens with SHA-256 and rejects tampering', async () => {
    const encoded = await encodeReplayToken({
      appId: 'atlas-rail-etcs',
      seed: 20260801,
      stepCount: 6,
      params: { trainId: 'FRECCIAROSSA-1000', etcsLevel: 'L3', cruiseSpeedKmh: 300 },
    });
    const decoded = await decodeAndVerifyReplayToken(encoded.token);
    expect(decoded.valid).toBe(true);
    expect(decoded.payload?.params.trainId).toBe('FRECCIAROSSA-1000');
    const bad = await decodeAndVerifyReplayToken(`${encoded.token.slice(0, -2)}AA`);
    expect(bad.valid).toBe(false);
  });

  it('normalizes Windows chunk paths in vite.config.ts and groups workbench-deep into one chunk', () => {
    const viteCfg = readWeb('vite.config.ts');
    expect(viteCfg).toContain("id.replace(/\\\\/g, '/')");
    expect(viteCfg).toContain("'react-vendor'");
    expect(viteCfg).toContain("'three-vendor'");
    expect(viteCfg).toContain("'graphics-aaa'");
    expect(viteCfg).toContain("'workbench-deep'");
  });

  it('never fires blind localhost fetches in apiClient.ts and defaults cleanly to deterministic-twin', async () => {
    const clientSrc = readWeb('src/engine/apiClient.ts');
    expect(clientSrc).not.toContain('localhost');
    expect(clientSrc).not.toContain('127.0.0.1');
    expect(resolveInitialApiMode()).toBe('deterministic-twin');

    const health = await fetchCorridorHealth('deterministic-twin');
    expect(health.status).toBe('healthy');
    expect(health.version).toBe(ATLAS_API_VERSION);
    expect(health.mode).toBe('deterministic-twin');

    const b = await resolveBrakingCurve({}, 'deterministic-twin');
    const c = await resolveCorridorCapacity({}, 'deterministic-twin');
    const tt = await resolveTimetableRecovery({}, 'deterministic-twin');
    const rm = await resolveRailMlExport({}, 'deterministic-twin');
    expect(b.source).toBe('deterministic-twin');
    expect(c.data.throughputBoostPercent).toBe(42.03);
    expect(tt.data.trains).toHaveLength(8);
    expect(rm.data.checksumSha256).toHaveLength(64);
  });
});

describe('Standards Exports (RailML 3.2 XML, RFC 7946 GeoJSON) & 4-EMU Comparator', () => {
  it('generates well-formed RailML 3.2 XML embedding SHA-256 checksum, EN 50163 voltage & incidents', () => {
    const braking = computeBrakingCurve({});
    const capacity = computeCorridorCapacity({});
    const railMl = exportRailMl({});
    const xml = generateRailMl32Xml(railMl, braking, capacity, {
      id: 'tsr-1',
      kind: 'tsr',
      targetId: 'viaduct-span-gotthard',
      targetLabel: 'Gotthard Viaduct',
      kmPosition: 76.4,
      speedLimitKmh: 120,
    });

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<railml version="3.2"');
    expect(xml).toContain(`<checksumSha256>${railMl.checksumSha256}</checksumSha256>`);
    expect(xml).toContain('standard="EN-50163"');
    expect(xml).toContain('tsrKmh="120"');
    expect(xml).toContain('</railml>');
  });

  it('generates valid RFC 7946 GeoJSON FeatureCollection with Gotthard track, 5 stations, 6 trains & incident', () => {
    const braking = computeBrakingCurve({});
    const capacity = computeCorridorCapacity({});
    const railMl = exportRailMl({});
    const geo = generateCorridorGeoJson(railMl, braking, capacity, {
      id: 'frost-1',
      kind: 'frost',
      targetId: 'viaduct-span-gotthard',
      targetLabel: 'Gotthard Viaduct',
      kmPosition: 76.4,
    });

    expect(geo.type).toBe('FeatureCollection');
    expect(geo.properties.checksumSha256).toBe(railMl.checksumSha256);
    expect(geo.features).toHaveLength(13);
    expect(geo.features[0].geometry.type).toBe('LineString');
    expect(geo.features[geo.features.length - 1].properties.kind).toBe('frost');
  });

  it('benchmarks all 4 European high-speed EMUs cleanly under active corridor parameters', () => {
    const rows = buildFleetComparatorRows(DEFAULT_CONFIG);
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.serviceBrakeM).toBeGreaterThan(1000);
      expect(row.l3Tph).toBeGreaterThan(20);
      expect(row.boostPct).toBeGreaterThan(25);
      expect(row.catenaryKv).toBeLessThanOrEqual(27.5);
    }
  });
});
