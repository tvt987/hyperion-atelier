import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  API_VERSION,
  buildFastApiRupturePayload,
  detectInitialApiMode,
  evaluateDeterministicBundle,
  fetchSimulationBundle,
} from './apiClient';
import { compareHistoricalScenarios, optimizeBaseIsolation } from './seismicAnalytics';
import { DIURNAL_PRESET_HOURS, SEISMIC_CAMERA_PRESETS } from './seismicBasin3dEngine';
import {
  createBayWaterCutawayGeometry,
  createChamferedSlabGeometry,
  createCrustalTopGeometry,
  createDistantHeadlandGeometry,
  createGraniteBoulderGeometry,
  createMultiTierConiferCrownGeometry,
  createSlipChevronGeometry,
  createSurveyBoatGeometry,
  createWatertightCutawaySkirtGeometry,
  normalizePlanarBoxUvs,
} from './seismicGeometryBuilders';
import { SCENARIO_PRESETS } from './seismicPhysics';
import { decodeAndVerifyReplayToken, encodeReplayToken } from './deterministicReplayCodec';
import {
  BASIN_BLOCK_DEPTH,
  BASIN_BLOCK_WIDTH,
  bakeCrustalTerrainDataTextures,
  createBayWaterCutawayMaterial,
  createCrustalStrataCutawayMaterial,
  createDistantHeadlandMaterial,
  createSeismicWavefieldMaterial,
  evaluateBasinElevation,
  evaluateBasinSoftness,
} from '../graphics/seismicShaders';

describe('Wave 11 AAA Procedural Geometry & UV Craftsmanship', () => {
  it('samples realistic stratified topography from submerged coastal bay to upland ridge', () => {
    const upland = evaluateBasinElevation(-22, -14);
    const alluvialPlain = evaluateBasinElevation(6, 2);
    const seabed = evaluateBasinElevation(26, 2);
    expect(upland).toBeGreaterThan(2.5);
    expect(alluvialPlain).toBeGreaterThan(0.5);
    expect(alluvialPlain).toBeLessThan(1.8);
    expect(seabed).toBeLessThan(-0.8);

    const softBasin = evaluateBasinSoftness(6, 2);
    const stiffRidge = evaluateBasinSoftness(-20, -10);
    expect(softBasin).toBeGreaterThan(stiffRidge);
  });

  it('builds <= 112x112 crustal top geometry with non-flat elevations and valid UVs', () => {
    const geo = createCrustalTopGeometry(96, 68);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    expect(pos.count).toBe(97 * 69);
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
      expect(uv.getX(i)).toBeLessThanOrEqual(1);
    }
    expect(maxY - minY).toBeGreaterThan(4.5);
    geo.dispose();
  });

  it('builds watertight 4-wall cutaway skirt matching crustal top rim edges', () => {
    const skirt = createWatertightCutawaySkirtGeometry(96, 68);
    expect(skirt.attributes.position.count).toBeGreaterThan(300);
    expect(skirt.index).not.toBeNull();
    skirt.dispose();
  });

  it('projects consistent world-space planar box UVs on extruded architectural slabs', () => {
    const slab = createChamferedSlabGeometry(8, 5, 0.4, 0.25);
    const uv = slab.attributes.uv as THREE.BufferAttribute;
    expect(uv.count).toBeGreaterThan(20);
    let minU = Infinity;
    let maxU = -Infinity;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      expect(Number.isFinite(u)).toBe(true);
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
    }
    expect(maxU - minU).toBeGreaterThan(1.0);
    expect(maxU - minU).toBeLessThan(6.0);
    slab.dispose();

    const rawBox = new THREE.BoxGeometry(10, 4, 6);
    normalizePlanarBoxUvs(rawBox);
    expect(rawBox.attributes.uv.count).toBe(rawBox.attributes.position.count);
    rawBox.dispose();
  });

  it('constructs non-primitive distant headlands, 3-tier conifers, and survey boats', () => {
    const head = createDistantHeadlandGeometry();
    const tree = createMultiTierConiferCrownGeometry();
    const boat = createSurveyBoatGeometry();
    expect(head.attributes.position.count).toBeGreaterThan(150);
    expect(tree.attributes.position.count).toBeGreaterThanOrEqual(24);
    expect(boat.attributes.position.count).toBeGreaterThan(20);
    expect(BASIN_BLOCK_WIDTH).toBeGreaterThan(40);
    expect(BASIN_BLOCK_DEPTH).toBeGreaterThan(30);
    head.dispose();
    tree.dispose();
    boat.dispose();
  });
});

describe('Wave 11 Baked DataTextures & Custom GLSL Shaders', () => {
  it('bakes 256/512 crustal & headland DataTextures with RGBA elevation/slope/Vs30 data', () => {
    const baked = bakeCrustalTerrainDataTextures(256);
    expect(baked.terrainDataTex.image.width).toBe(256);
    expect(baked.terrainDataTex.image.height).toBe(256);
    expect((baked.terrainDataTex.image.data as Uint8Array).length).toBe(256 * 256 * 4);
    expect(baked.headlandDataTex.image.width).toBe(256);
    baked.terrainDataTex.dispose();
    baked.headlandDataTex.dispose();
  });

  it('includes Three.js tone mapping & colorspace output fragments in all 3 crustal GLSL shaders', () => {
    const baked = bakeCrustalTerrainDataTextures(256);
    const waveMat = createSeismicWavefieldMaterial(baked.terrainDataTex);
    const strataMat = createCrustalStrataCutawayMaterial();
    const headlandMat = createDistantHeadlandMaterial(baked.headlandDataTex);

    for (const mat of [waveMat, strataMat, headlandMat]) {
      expect(mat.fragmentShader).toContain('#include <tonemapping_fragment>');
      expect(mat.fragmentShader).toContain('#include <colorspace_fragment>');
      expect(mat.userData.tvtCustomShader).toBeTruthy();
      mat.dispose();
    }
    baked.terrainDataTex.dispose();
    baked.headlandDataTex.dispose();
  });

  it('defaults arrival sky to crisp 15:30 Coastal Clarity distinct from pink-amber sunset', () => {
    expect(DIURNAL_PRESET_HOURS.coastal).toBeGreaterThan(14.0);
    expect(DIURNAL_PRESET_HOURS.coastal).toBeLessThan(16.0);
    expect(DIURNAL_PRESET_HOURS.night).toBeGreaterThan(19.5);
    expect(Object.keys(SEISMIC_CAMERA_PRESETS)).toEqual(['basin', 'fault', 'lrb', 'aerial']);
  });
});

describe('API Mode, Historical Comparator & LRB Pareto Optimizer', () => {
  it('defaults cleanly to deterministic-twin with zero blind localhost probes', () => {
    expect(API_VERSION).toBe('4.0.0');
    expect(detectInitialApiMode('')).toBe('deterministic-twin');
    expect(detectInitialApiMode('?api=live')).toBe('live-api');
  });

  it('evaluates full deterministic bundle and compares all 4 historical megathrust/fault events', () => {
    const bundle = evaluateDeterministicBundle(SCENARIO_PRESETS[0].input);
    expect(bundle.exportBundle.quakemlSha256).toMatch(/^[0-9a-f]{64}$/);
    const hist = compareHistoricalScenarios();
    expect(hist).toHaveLength(4);
    expect(hist.every((h) => h.driftReductionPct >= 60)).toBe(true);
    const opt = optimizeBaseIsolation(
      SCENARIO_PRESETS[0].input,
      bundle.rupture.pgaG,
      bundle.rupture.momentMagnitude,
      30,
    );
    expect(opt.optimalMoatClearanceCm).toBeLessThanOrEqual(30.01);
    expect(opt.candidates.length).toBeGreaterThan(10);
  });

  it('constructs watertight bay water cutaway, smooth granite boulders, slip chevrons, and BayWaterCutawayGLSL', () => {
    const bayGeo = createBayWaterCutawayGeometry(0.02, 36);
    const boulderGeo = createGraniteBoulderGeometry();
    const chevronGeo = createSlipChevronGeometry();
    const bayMat = createBayWaterCutawayMaterial();

    expect(bayGeo.attributes.position.count).toBe(37 * 2);
    expect(boulderGeo.attributes.position.count).toBeGreaterThan(100);
    expect(chevronGeo.attributes.position.count).toBeGreaterThan(20);
    expect(bayMat.userData.tvtCustomShader).toBe('BayWaterCutawayGLSL');
    expect(bayMat.fragmentShader).toContain('#include <tonemapping_fragment>');
    expect(bayMat.fragmentShader).toContain('#include <colorspace_fragment>');

    bayGeo.dispose();
    boulderGeo.dispose();
    chevronGeo.dispose();
    bayMat.dispose();
  });

  it('enforces Wave 11 Field-Hardening Rules 9-11: fenceSync pacing, 0 backdrop-blur, and deterministic FastAPI fallback', async () => {
    const rtSrc = fs.readFileSync(path.resolve(__dirname, '../graphics/studioStageRuntime.ts'), 'utf-8');
    const cssSrc = fs.readFileSync(path.resolve(__dirname, '../styles/observatory.css'), 'utf-8');
    const vpSrc = fs.readFileSync(path.resolve(__dirname, '../components/Seismic3DViewport.tsx'), 'utf-8');

    expect(rtSrc).toContain('fenceSync(');
    expect(rtSrc).toContain('clientWaitSync(');
    expect(vpSrc).toContain('preserveDrawingBuffer: false');
    expect(vpSrc).toContain('controls.enableZoom = false');
    expect(vpSrc).toContain('ev.ctrlKey || ev.metaKey || ev.altKey');
    expect(vpSrc).toContain('btn-zoom-in');
    expect(vpSrc).not.toContain('onClockTick');
    expect(cssSrc).not.toContain('backdrop-filter');
    expect(cssSrc).not.toContain('scroll-behavior: smooth');

    const payload = buildFastApiRupturePayload(SCENARIO_PRESETS[0].input);
    expect(payload.fault_length_km).toBe(SCENARIO_PRESETS[0].input.faultLengthKm);
    const fallback = await fetchSimulationBundle(SCENARIO_PRESETS[0].input, 'deterministic-twin');
    expect(fallback.mode).toBe('deterministic-twin');
    expect(fallback.rupture.momentMagnitude).toBeCloseTo(7.31, 2);

    const encoded = await encodeReplayToken({
      appId: 'quake-seismic-twin',
      seed: 20260915,
      stepCount: 45,
      params: { faultType: 'strike_slip', faultLengthKm: 120, vs30Ms: 280 },
    });
    const decoded = await decodeAndVerifyReplayToken(encoded.token);
    expect(decoded.valid).toBe(true);
    expect(decoded.payload?.params.faultLengthKm).toBe(120);
    const bad = await decodeAndVerifyReplayToken(`${encoded.token.slice(0, -2)}ZZ`);
    expect(bad.valid).toBe(false);
  });
});
