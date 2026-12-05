import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MAX_TOKAMAK_PARTICLES,
  SCENE_MAJOR_SCALE,
  TOKAMAK_COMPUTE_MANIFEST,
  TOKAMAK_MHD_WGSL,
  detectComputeBackend,
  packTokamakUniforms,
  seedTokamakParticleBuffer,
  stepTokamakParticleCpu,
  stepTokamakParticlesInPlace,
  toSceneToroidalRadii,
} from './tokamakComputeBridge';
import { parseWgslStructs, validateWgslKernelContract } from './wgslContractValidator';
import { SplitMix32 } from './splitmix32';

const GOLDEN_PATH = path.resolve(__dirname, '..', '..', '..', 'tests', 'golden_vectors.json');
const GOLDEN = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));

describe('Wave 12 WebGPU WGSL 50K MHD Static Contract Verification', () => {
  it('validates TOKAMAK_MHD_WGSL against full binding, alignment, and workgroup contract', () => {
    const res = validateWgslKernelContract(TOKAMAK_COMPUTE_MANIFEST);
    expect(res.errors).toEqual([]);
    expect(res.valid).toBe(true);
    expect(res.workgroupSize).toBe(128);
    expect(res.bindingsFound).toHaveLength(3);
  });

  it('verifies TokamakUniforms exact 32-byte 16-byte-aligned field layout with zero vec3 traps', () => {
    const structs = parseWgslStructs(TOKAMAK_MHD_WGSL);
    const u = structs.find((s) => s.name === 'TokamakUniforms');
    const p = structs.find((s) => s.name === 'Particle');
    expect(u).toBeDefined();
    expect(u!.byteSize).toBe(32);
    expect(u!.hasVec3Field).toBe(false);
    expect(u!.fields.map((f) => [f.name, f.offset, f.size])).toEqual([
      ['dt', 0, 4],
      ['majorRadiusR0', 4, 4],
      ['minorRadiusA', 8, 4],
      ['safetyFactorQ', 12, 4],
      ['toroidalOmega', 16, 4],
      ['radialConfinement', 20, 4],
      ['particleCount', 24, 4],
      ['pad0', 28, 4],
    ]);
    expect(p).toBeDefined();
    expect(p!.byteSize).toBe(32);
  });

  it('packs 32-byte TokamakUniforms into MAJOR_SCALE=3.15 scene coordinates and blocks NaN/-1 OOB wraparound', () => {
    const buf = new ArrayBuffer(32);
    const { majorRadiusScene, minorRadiusScene } = toSceneToroidalRadii(6.2, 2.0, 0.88);
    expect(majorRadiusScene).toBeCloseTo(SCENE_MAJOR_SCALE, 5);
    expect(majorRadiusScene + minorRadiusScene).toBeLessThan(4.2);

    packTokamakUniforms(
      buf,
      { majorRadiusM: 6.2, minorRadiusM: 2.0, toroidalFieldT: 5.3, kinkPerturbation: 0.14 },
      2.996,
      0.016,
      50000,
    );
    const f32 = new Float32Array(buf);
    const u32 = new Uint32Array(buf);
    expect(f32[0]).toBeCloseTo(0.016, 5);
    expect(f32[1]).toBeCloseTo(SCENE_MAJOR_SCALE, 5);
    expect(f32[2]).toBeCloseTo(minorRadiusScene, 5);
    expect(f32[3]).toBeCloseTo(2.996, 3);
    expect(f32[4]).toBeCloseTo(0.45 * 5.3, 4);
    expect(f32[5]).toBeCloseTo(1.0 - 0.14 * 0.04, 5);
    expect(u32[6]).toBe(MAX_TOKAMAK_PARTICLES);
    expect(u32[7]).toBe(0);

    // Adversarial NaN / Infinity / negative particleCount wraparound defense
    packTokamakUniforms(
      buf,
      { majorRadiusM: Number.NaN, minorRadiusM: Number.POSITIVE_INFINITY, toroidalFieldT: Number.NaN, kinkPerturbation: -5 },
      Number.NaN,
      Number.POSITIVE_INFINITY,
      -1,
    );
    expect(Number.isFinite(f32[0])).toBe(true);
    expect(Number.isFinite(f32[1])).toBe(true);
    expect(Number.isFinite(f32[2])).toBe(true);
    expect(Number.isFinite(f32[3])).toBe(true);
    expect(u32[6]).toBe(0); // NEVER wraps to 4294967295!

    packTokamakUniforms(
      buf,
      { majorRadiusM: 6.2, minorRadiusM: 2.0, toroidalFieldT: 5.3, kinkPerturbation: 0.14 },
      3.0,
      0.016,
      999999,
    );
    expect(u32[6]).toBe(MAX_TOKAMAK_PARTICLES);
  });

  it('catches vec3 alignment hazards, f64, wrong workgroup size, and broken braces in negative fuzz tests', () => {
    const vec3Bad = validateWgslKernelContract({
      ...TOKAMAK_COMPUTE_MANIFEST,
      wgslSource: TOKAMAK_MHD_WGSL.replace('majorRadiusR0: f32,', 'badVec: vec3<f32>,'),
    });
    expect(vec3Bad.valid).toBe(false);
    expect(vec3Bad.errors.some((e) => e.includes('UNIFORM_VEC3_ALIGNMENT_HAZARD'))).toBe(true);

    const f64Bad = validateWgslKernelContract({
      ...TOKAMAK_COMPUTE_MANIFEST,
      wgslSource: TOKAMAK_MHD_WGSL.replace('dt: f32,', 'dt: f64,'),
    });
    expect(f64Bad.valid).toBe(false);
    expect(f64Bad.errors).toContain('ILLEGAL_F64_TYPE_IN_WGSL');

    const wgBad = validateWgslKernelContract({
      ...TOKAMAK_COMPUTE_MANIFEST,
      wgslSource: TOKAMAK_MHD_WGSL.replace('@workgroup_size(128)', '@workgroup_size(32)'),
    });
    expect(wgBad.valid).toBe(false);
    expect(wgBad.errors.some((e) => e.includes('INVALID_WORKGROUP_SIZE_32'))).toBe(true);

    const braceBad = validateWgslKernelContract({
      ...TOKAMAK_COMPUTE_MANIFEST,
      wgslSource: `${TOKAMAK_MHD_WGSL}\n{`,
    });
    expect(braceBad.valid).toBe(false);
    expect(braceBad.errors.some((e) => e.includes('UNBALANCED_BRACES'))).toBe(true);
  });

  it('matches in-place zero-alloc Float32Array stepper to scalar stepTokamakParticleCpu at 0 ULP across 1,000 particles', () => {
    const count = 1000;
    const buf = seedTokamakParticleBuffer(count, 3.15, 1.01, 0x20261205);
    const snapshot = new Float32Array(buf);
    const outPos = new Float32Array(count * 3);
    const step = {
      dt: 0.016,
      majorRadiusR0: 3.15,
      minorRadiusA: 1.01,
      safetyFactorQ: 3.0,
      toroidalOmega: 2.385,
      radialConfinement: 0.9944,
    };

    stepTokamakParticlesInPlace(buf, count, step, outPos, 1.7);

    for (let i = 0; i < count; i++) {
      const b = i * 8;
      const ref = stepTokamakParticleCpu(
        {
          px: snapshot[b + 0],
          py: snapshot[b + 1],
          pz: snapshot[b + 2],
          pw: snapshot[b + 3],
          vx: snapshot[b + 4],
          vy: snapshot[b + 5],
          vz: snapshot[b + 6],
          vw: snapshot[b + 7],
        },
        step,
      );
      expect(buf[b + 0]).toBe(ref.px);
      expect(buf[b + 1]).toBe(ref.py);
      expect(buf[b + 2]).toBe(ref.pz);
      expect(buf[b + 4]).toBe(ref.vx);
      expect(buf[b + 5]).toBe(ref.vy);
      expect(buf[b + 6]).toBe(ref.vz);
      expect(outPos[i * 3 + 0]).toBe(ref.px);
      expect(outPos[i * 3 + 1]).toBeCloseTo(ref.py * 1.7, 5);
      expect(outPos[i * 3 + 2]).toBe(ref.pz);
    }
  });

  it('degrades detectComputeBackend cleanly on missing GPU, null adapter, or throwing requestAdapter', async () => {
    const noNav = await detectComputeBackend(null);
    expect(noNav.backend).toBe('webgl2-fallback');

    const nullAdapter = await detectComputeBackend({
      gpu: { requestAdapter: async () => null },
    });
    expect(nullAdapter.backend).toBe('webgl2-fallback');

    const throwing = await detectComputeBackend({
      gpu: {
        requestAdapter: async () => {
          throw new Error('blocked by sandbox');
        },
      },
    });
    expect(throwing.backend).toBe('webgl2-fallback');

    const okGpu = await detectComputeBackend({
      gpu: { requestAdapter: async () => ({ name: 'RTX Test Adapter' }) },
    });
    expect(okGpu.backend).toBe('webgpu');
    expect(okGpu.adapterLabel).toBe('RTX Test Adapter');
  });

  it('matches Python SplitMix32 cross-runtime SHA-256 parity digest bit-for-bit', () => {
    const expected = GOLDEN.splitmix32;
    const batch = SplitMix32.generateParityBatch(expected.seed, expected.count);
    const sha256 = crypto.createHash('sha256').update(batch.bytePayload).digest('hex');
    expect(batch.first5Uint32).toEqual(expected.first5_uint32);
    expect(batch.last5Uint32).toEqual(expected.last5_uint32);
    expect(batch.checksumXor).toBe(expected.checksum_xor);
    expect(sha256).toBe(expected.sha256_le_hex);
  });
});
