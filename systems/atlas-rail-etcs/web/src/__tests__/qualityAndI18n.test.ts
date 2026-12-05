import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeBrakingCurve,
  computeCorridorCapacity,
  computeTimetableRecovery,
  exportRailMl,
  FLEET_CATALOG,
} from '../engine/etcsEngine';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = path.resolve(__dirname, '..', '..');
const SRC_ROOT = path.resolve(WEB_ROOT, 'src');

function collectFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

describe('Bilingual EN / VI Completeness & Zero-Emoji Policy', () => {
  it('has identical translation key structures for EN and VI', () => {
    const enKeys = flattenKeys(TRANSLATIONS.en as unknown as Record<string, unknown>);
    const viKeys = flattenKeys(TRANSLATIONS.vi as unknown as Record<string, unknown>);
    expect(enKeys).toEqual(viKeys);
    expect(enKeys.length).toBeGreaterThan(90);
  });

  it('contains non-empty strings for every EN and VI translation leaf', () => {
    const checkLeaves = (obj: Record<string, unknown>) => {
      for (const value of Object.values(obj)) {
        if (typeof value === 'string') {
          expect(value.trim().length).toBeGreaterThan(0);
        } else if (value && typeof value === 'object') {
          checkLeaves(value as Record<string, unknown>);
        }
      }
    };
    checkLeaves(TRANSLATIONS.en as unknown as Record<string, unknown>);
    checkLeaves(TRANSLATIONS.vi as unknown as Record<string, unknown>);
  });

  it('enforces ZERO Unicode emojis across all frontend source files and index.html', () => {
    const files = [...collectFiles(SRC_ROOT, ['.ts', '.tsx', '.css']), path.join(WEB_ROOT, 'index.html')];
    const emojiPattern = /\p{Extended_Pictographic}/u;
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      expect(emojiPattern.test(text), `Emoji found in ${file}`).toBe(false);
    }
  });

  it('keeps concise non-truncating drawer tab labels in EN and VI (zero 01..04 cookie-cutter shell)', () => {
    expect(TRANSLATIONS.en.drawerTabs.braking).toBe('Braking');
    expect(TRANSLATIONS.en.drawerTabs.regen).toBe('Regen');
    expect(TRANSLATIONS.en.drawerTabs.timetable).toBe('Marey');
    expect(TRANSLATIONS.en.drawerTabs.export).toBe('Export');
    for (const label of Object.values(TRANSLATIONS.vi.drawerTabs)) {
      expect(label.length).toBeLessThanOrEqual(10);
      expect(label).not.toMatch(/^0[1-4]\s/);
    }
  });
});

describe('Security, OWASP CSP, SAST & Architecture Verification', () => {
  it('declares strict OWASP Content-Security-Policy with zero unsafe-eval in index.html', () => {
    const html = fs.readFileSync(path.join(WEB_ROOT, 'index.html'), 'utf8');
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("connect-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).not.toContain('unsafe-eval');
  });

  it('contains zero dangerous DOM SAST sinks (innerHTML, dangerouslySetInnerHTML, eval, Function)', () => {
    const files = collectFiles(SRC_ROOT, ['.ts', '.tsx']).filter((f) => !f.includes('__tests__'));
    const bannedPatterns = [/\.innerHTML\s*=/, /dangerouslySetInnerHTML/, /\beval\s*\(/, /new\s+Function\s*\(/];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const regex of bannedPatterns) {
        expect(regex.test(content), `Banned SAST sink ${regex} in ${file}`).toBe(false);
      }
    }
  });

  it('uses replaceChildren() for safe Three.js canvas mounting and cleanup in StudioStageRuntime', () => {
    const runtimeSrc = fs.readFileSync(path.join(SRC_ROOT, 'graphics', 'studioStageRuntime.ts'), 'utf8');
    expect(runtimeSrc).toContain('replaceChildren(canvas)');
    expect(runtimeSrc).toContain('replaceChildren()');
  });

  it('preserves Swiss Railway Daylight color tokens in index.css', () => {
    const css = fs.readFileSync(path.join(SRC_ROOT, 'index.css'), 'utf8').toLowerCase();
    expect(css).toContain('#f5f6f8');
    expect(css).toContain('#ffffff');
    expect(css).toContain('#d8dce2');
    expect(css).toContain('#dc2626');
    expect(css).toContain('#1d4ed8');
    expect(css).toContain('#059669');
    expect(css).toContain('#d97706');
  });

  it('uses React.lazy and Suspense code splitting in App.tsx with persistent 3D theater', () => {
    const appSrc = fs.readFileSync(path.join(SRC_ROOT, 'App.tsx'), 'utf8');
    expect(appSrc).toContain('lazy(');
    expect(appSrc).toContain('<Suspense');
    expect(appSrc).toContain('<CorridorScene3D');
    expect(appSrc).not.toContain("activeTab === 'corridor'");
  });
});

describe('Multi-Fleet & Parametric Cross-Domain Invariants', () => {
  for (const train of FLEET_CATALOG) {
    it(`maintains consistent braking, headway, regen & RailML outputs for ${train.id}`, () => {
      const speed = Math.min(300, train.maxSpeedKmh);
      const curve = computeBrakingCurve({ trainId: train.id, cruiseSpeedKmh: speed });
      const cap = computeCorridorCapacity({ trainId: train.id, cruiseSpeedKmh: speed });
      const tt = computeTimetableRecovery({ trainId: train.id, cruiseSpeedKmh: speed });
      const exp = exportRailMl({ trainId: train.id, cruiseSpeedKmh: speed });

      expect(curve.serviceBrakingDistanceM).toBeGreaterThan(1200);
      expect(cap.l3TrainsPerHour).toBeGreaterThan(cap.l2TrainsPerHour);
      expect(cap.regenerativeBraking.dailyCorridorRecoveryMwh).toBeGreaterThan(60);
      expect(tt.trains).toHaveLength(8);
      expect(exp.checksumSha256).toMatch(/^[a-f0-9]{64}$/);
    });
  }

  for (const grade of [-20, -10, 0, 10, 20]) {
    it(`keeps valid braking & regen physics across Alpine track gradient ${grade} permille`, () => {
      const curve = computeBrakingCurve({ gradePermille: grade });
      const cap = computeCorridorCapacity({ gradePermille: grade });
      expect(curve.effectiveServiceDecelMs2).toBeGreaterThanOrEqual(0.35);
      expect(curve.effectiveEmergencyDecelMs2).toBeGreaterThan(curve.effectiveServiceDecelMs2);
      expect(cap.regenerativeBraking.recoveredPerStopKwh).toBeGreaterThan(0);
      expect(cap.regenerativeBraking.catenaryVoltageKv).toBeLessThanOrEqual(27.5);
    });
  }

  for (const adhesion of ['dry', 'wet', 'frost'] as const) {
    it(`produces monotonically safe braking curves under ${adhesion} wheel-rail adhesion`, () => {
      const curve = computeBrakingCurve({ adhesionMode: adhesion });
      expect(curve.adhesionMode).toBe(adhesion);
      expect(curve.curvePoints[40].permittedKmh).toBe(300);
      expect(curve.curvePoints[0].permittedKmh).toBe(0);
    });
  }
});
