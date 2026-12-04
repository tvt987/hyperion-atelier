import { describe, expect, it } from 'vitest';
import { FLAGSHIP_WORKS } from '../../data/atelierContent';
import {
  buildStackWavePills,
  countStackWaveFilters,
  filterFlagshipWorks,
  matchesSearchQuery,
  matchesStackWaveFilter,
  WAVE10_WORK_IDS,
  WAVE6_WORK_IDS,
  WAVE7_WORK_IDS,
  WAVE8_WORK_IDS,
} from '../galleryFilter';

describe('HYPERION ATELIER v18.0 — Instant Gallery Search & Stack/Wave Filter Engine', () => {
  it('computes exact filter counts across all 66 showcase apps (66 / 4 / 21 / 10 / 3 / 37 / 27 / 58)', () => {
    const counts = countStackWaveFilters(FLAGSHIP_WORKS);
    expect(counts.all).toBe(66);
    expect(counts.wave10).toBe(4);
    expect(counts.wave8).toBe(21);
    expect(counts.wave7).toBe(10);
    expect(counts.wave6).toBe(3);
    expect(counts.dotnet).toBe(37);
    expect(counts.fastapi).toBe(27);
    expect(counts.webgl3d).toBe(58);
    expect(WAVE10_WORK_IDS.size).toBe(4);
    expect(WAVE8_WORK_IDS.size).toBe(21);
    expect(WAVE7_WORK_IDS.size).toBe(10);
    expect(WAVE6_WORK_IDS.size).toBe(3);
  });

  it('generates exact minimalist Swiss Atelier stack/wave pill labels with Wave 10 (4) and zero UI emojis', () => {
    const counts = countStackWaveFilters(FLAGSHIP_WORKS);
    const pills = buildStackWavePills(counts);
    expect(pills.map((p) => p.labelEn)).toEqual([
      'All (66)',
      'Wave 10 (4)',
      'Wave 8 (21)',
      'Wave 7 Frontier v3.0',
      'Wave 6 Runtime v3.0',
      '.NET 10 (37)',
      'FastAPI (27)',
      '3D WebGL (58)',
    ]);

    const emojiRe = /\p{Emoji_Presentation}/u;
    for (const pill of pills) {
      expect(emojiRe.test(pill.labelEn)).toBe(false);
      expect(emojiRe.test(pill.labelVi)).toBe(false);
    }
  });

  it('filters Wave 10 Crown Jewels (4) exclusively with 2 .NET 10 + 2 FastAPI and 4/4 Three.js 3D', () => {
    const wave10 = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'wave10',
      query: '',
    });
    expect(wave10.map((w) => w.id)).toEqual([
      'nexus-gpu-raycluster',
      'synapse-robotics-ik',
      'aegis-zero-trust-iam',
      'helios-climate-grid',
    ]);
    expect(wave10.every((w) => matchesStackWaveFilter(w, 'webgl3d'))).toBe(true);
    expect(wave10.every((w) => !matchesStackWaveFilter(w, 'wave8'))).toBe(true);
    expect(wave10.filter((w) => matchesStackWaveFilter(w, 'dotnet'))).toHaveLength(2);
    expect(wave10.filter((w) => matchesStackWaveFilter(w, 'fastapi'))).toHaveLength(2);
  });

  it('filters Wave 6 Runtime and Wave 7 Frontier cleanly and exclusively', () => {
    const wave6 = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'wave6',
      query: '',
    });
    expect(wave6.map((w) => w.id)).toEqual([
      'chronicle-durable-engine',
      'sentinel-agent-firewall',
      'tensor-roofline-studio',
    ]);

    const wave7 = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'wave7',
      query: '',
    });
    expect(wave7).toHaveLength(10);
    expect(wave7.every((w) => !matchesStackWaveFilter(w, 'wave6'))).toBe(true);
    expect(wave7.every((w) => !matchesStackWaveFilter(w, 'wave8'))).toBe(true);
    expect(wave7.every((w) => !matchesStackWaveFilter(w, 'wave10'))).toBe(true);
    expect(wave7.every((w) => matchesStackWaveFilter(w, 'webgl3d'))).toBe(true);
  });

  it('filters Wave 8 Frontier (21) cleanly and exclusively from Wave 10, Wave 7, and Wave 6', () => {
    const wave8 = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'wave8',
      query: '',
    });
    expect(wave8).toHaveLength(21);
    expect(wave8.every((w) => !matchesStackWaveFilter(w, 'wave10'))).toBe(true);
    expect(wave8.every((w) => !matchesStackWaveFilter(w, 'wave7'))).toBe(true);
    expect(wave8.every((w) => !matchesStackWaveFilter(w, 'wave6'))).toBe(true);
    expect(wave8.every((w) => matchesStackWaveFilter(w, 'webgl3d'))).toBe(true);
    expect(wave8.filter((w) => matchesStackWaveFilter(w, 'dotnet'))).toHaveLength(11);
    expect(wave8.filter((w) => matchesStackWaveFilter(w, 'fastapi'))).toHaveLength(10);
  });

  it('partitions .NET 10 (37) and FastAPI (27) cleanly across all 64 full-stack systems', () => {
    const dotnet = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'dotnet',
      query: '',
    });
    const fastapi = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'fastapi',
      query: '',
    });
    expect(dotnet).toHaveLength(37);
    expect(fastapi).toHaveLength(27);

    const overlap = dotnet.filter((d) => fastapi.some((f) => f.id === d.id));
    expect(overlap).toHaveLength(0);
  });

  it('supports Wave 8 & Wave 10 keyword search across all 15 monorepo systems and bilingual VI/EN', () => {
    const hft = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'wave8',
      query: 'fpga canyon',
    });
    expect(hft.map((w) => w.id)).toEqual(['kestrel-hft-matching']);

    const spiffe = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'wave10',
      query: 'spiffe zanzibar',
    });
    expect(spiffe.map((w) => w.id)).toEqual(['aegis-zero-trust-iam']);

    const wave8Monorepo = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'wave8',
      query: 'monorepo',
    });
    const wave10Monorepo = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'wave10',
      query: 'monorepo',
    });
    expect(wave8Monorepo).toHaveLength(11);
    expect(wave10Monorepo).toHaveLength(4);
    expect(wave8Monorepo.length + wave10Monorepo.length).toBe(15);

    const viSearch = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'all',
      query: 'Sài Gòn',
    });
    expect(viSearch.some((w) => w.id === 'fleetpulse-gis')).toBe(true);

    expect(matchesSearchQuery(FLAGSHIP_WORKS[0], '   ')).toBe(true);
  });
});
