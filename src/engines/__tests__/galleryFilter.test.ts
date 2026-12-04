import { describe, expect, it } from 'vitest';
import { FLAGSHIP_WORKS } from '../../data/atelierContent';
import {
  buildStackWavePills,
  countStackWaveFilters,
  filterFlagshipWorks,
  matchesSearchQuery,
  matchesStackWaveFilter,
  WAVE6_WORK_IDS,
  WAVE7_WORK_IDS,
} from '../galleryFilter';

describe('HYPERION ATELIER v15.0 — Instant Gallery Search & Stack/Wave Filter Engine', () => {
  it('computes exact filter counts across all 41 showcase apps (41 / 10 / 3 / 24 / 15 / 33)', () => {
    const counts = countStackWaveFilters(FLAGSHIP_WORKS);
    expect(counts.all).toBe(41);
    expect(counts.wave7).toBe(10);
    expect(counts.wave6).toBe(3);
    expect(counts.dotnet).toBe(24);
    expect(counts.fastapi).toBe(15);
    expect(counts.webgl3d).toBe(33);
    expect(WAVE7_WORK_IDS.size).toBe(10);
    expect(WAVE6_WORK_IDS.size).toBe(3);
  });

  it('generates exact minimalist Swiss Atelier stack/wave pill labels with zero UI emojis', () => {
    const counts = countStackWaveFilters(FLAGSHIP_WORKS);
    const pills = buildStackWavePills(counts);
    expect(pills.map((p) => p.labelEn)).toEqual([
      'All (41)',
      'Wave 7 Frontier v3.0',
      'Wave 6 Runtime v3.0',
      '.NET 10 (24)',
      'FastAPI (15)',
      '3D WebGL (33)',
    ]);

    const emojiRe = /\p{Emoji_Presentation}/u;
    for (const pill of pills) {
      expect(emojiRe.test(pill.labelEn)).toBe(false);
      expect(emojiRe.test(pill.labelVi)).toBe(false);
    }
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
    expect(wave7.every((w) => matchesStackWaveFilter(w, 'webgl3d'))).toBe(true);
  });

  it('partitions .NET 10 (24) and FastAPI (15) cleanly across all 39 full-stack monorepos', () => {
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
    expect(dotnet).toHaveLength(24);
    expect(fastapi).toHaveLength(15);

    const overlap = dotnet.filter((d) => fastapi.some((f) => f.id === d.id));
    expect(overlap).toHaveLength(0);
  });

  it('supports instant multi-token keyword, bilingual VI/EN, and composed category + stack/wave filtering', () => {
    const pgliteHits = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'wave6',
      query: 'pglite saga',
    });
    expect(pgliteHits).toHaveLength(1);
    expect(pgliteHits[0].id).toBe('chronicle-durable-engine');

    const aiWave6 = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'ai',
      stackWave: 'wave6',
      query: '',
    });
    expect(aiWave6.map((w) => w.id)).toEqual([
      'sentinel-agent-firewall',
      'tensor-roofline-studio',
    ]);

    const viSearch = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'all',
      query: 'Sài Gòn',
    });
    expect(viSearch.some((w) => w.id === 'fleetpulse-gis')).toBe(true);

    const saigonEn = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'all',
      stackWave: 'all',
      query: 'Saigon',
    });
    expect(saigonEn.length).toBeGreaterThanOrEqual(2);

    const empty = filterFlagshipWorks(FLAGSHIP_WORKS, {
      category: 'design',
      stackWave: 'wave7',
      query: 'nonexistent-protocol-xyz',
    });
    expect(empty).toHaveLength(0);

    expect(matchesSearchQuery(FLAGSHIP_WORKS[0], '   ')).toBe(true);
  });
});
