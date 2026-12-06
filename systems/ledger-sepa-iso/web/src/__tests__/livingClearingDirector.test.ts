import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CLEARING_PHASE_META,
  CLEARING_PHASE_ORDER,
  ClearingActivityDirector,
} from '../engines/clearingActivityDirector';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = resolve(__dirname, '../..');
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), 'utf-8');

describe('Wave 18 Living World ClearingActivityDirector & Actor Kinematics', () => {
  it('defines all 4 choreography phases in deterministic order with matching console modes', () => {
    expect(CLEARING_PHASE_ORDER).toEqual([
      'PACS008_INGEST',
      'LIQUIDITY_NET',
      'AML_SCREEN',
      'TIPS_FINALITY',
    ]);
    expect(CLEARING_PHASE_META.PACS008_INGEST.consoleMode).toBe('INGEST');
    expect(CLEARING_PHASE_META.LIQUIDITY_NET.consoleMode).toBe('NETTING');
    expect(CLEARING_PHASE_META.AML_SCREEN.consoleMode).toBe('AML_HOLD');
    expect(CLEARING_PHASE_META.TIPS_FINALITY.consoleMode).toBe('FINALITY');
  });

  it('strictly clamps dt to [0, 0.05] and ignores negative / non-finite deltas', () => {
    const dir = new ClearingActivityDirector('PACS008_INGEST', true);

    const sNeg = dir.step(-2.5);
    expect(sNeg.totalElapsedSec).toBe(0);
    expect(sNeg.phaseElapsedSec).toBe(0);

    const sNan = dir.step(Number.NaN);
    expect(sNan.totalElapsedSec).toBe(0);

    const sInf = dir.step(Number.POSITIVE_INFINITY);
    expect(sInf.totalElapsedSec).toBe(0);

    const sHuge = dir.step(5.0);
    expect(sHuge.totalElapsedSec).toBeCloseTo(0.05, 6);
    expect(sHuge.phaseElapsedSec).toBeCloseTo(0.05, 6);
  });

  it('auto-cycles seamlessly through all 4 phases and wraps back to phase 1', () => {
    const dir = new ClearingActivityDirector('PACS008_INGEST', true);
    const visited = new Set<string>([dir.getPhase()]);

    // Step in clamped 0.05s increments across ~28 seconds (full 4-phase cycle ~24.8s)
    for (let i = 0; i < 560; i++) {
      const snap = dir.step(0.05);
      visited.add(snap.phase);
    }

    expect(visited.size).toBe(4);
    expect(visited.has('PACS008_INGEST')).toBe(true);
    expect(visited.has('LIQUIDITY_NET')).toBe(true);
    expect(visited.has('AML_SCREEN')).toBe(true);
    expect(visited.has('TIPS_FINALITY')).toBe(true);
    // Wrapped around back into Phase 1
    expect(dir.getPhase()).toBe('PACS008_INGEST');
  });

  it('supports manual phase locking, immediate phase snap, and auto-cycle toggling', () => {
    const dir = new ClearingActivityDirector('PACS008_INGEST', true);
    expect(dir.isAutoCycle()).toBe(true);

    dir.setPhaseImmediate('AML_SCREEN', true);
    expect(dir.isAutoCycle()).toBe(false);
    const amlSnap = dir.getSnapshot();
    expect(amlSnap.phase).toBe('AML_SCREEN');
    expect(amlSnap.amlHoldWeight).toBe(1);
    expect(amlSnap.flaggedCapsuleT).toBe(1);
    expect(amlSnap.amlAlertIntensity).toBe(1);
    expect(amlSnap.officer.consoleScreenMode).toBe('AML_HOLD');
    // Clean transfers continue bypassing rapidly (<1.4s SLA) during Sanctions Hold
    expect(amlSnap.shuttleSpeed).toBeGreaterThan(1.3);

    // Stays locked on AML_SCREEN when auto-cycle is OFF
    for (let i = 0; i < 200; i++) {
      dir.step(0.05);
    }
    expect(dir.getPhase()).toBe('AML_SCREEN');

    // Toggle auto-cycle back ON and advance via nextPhase()
    expect(dir.toggleAutoCycle()).toBe(true);
    expect(dir.nextPhase()).toBe('TIPS_FINALITY');
  });

  it('drives distinct Officer, AML Shield Gate, Liquidity Shuttle, and Finality Crown kinematics per phase', () => {
    const dir = new ClearingActivityDirector('PACS008_INGEST', false);

    // Phase 2: Liquidity Netting -> golden mix rises and Officer gestures toward netting spine
    dir.setPhase('LIQUIDITY_NET', true);
    for (let i = 0; i < 40; i++) dir.step(0.05);
    const netSnap = dir.getSnapshot();
    expect(netSnap.nettingWeight).toBeGreaterThan(0.95);
    expect(netSnap.shuttleGoldMix).toBeGreaterThan(0.9);
    expect(netSnap.officer.leftShoulderZ).toBeGreaterThan(0.25);

    // Phase 3: AML Screen -> Sanctions Hold intercepts crimson capsule & spins compliance rings faster
    dir.setPhase('AML_SCREEN', true);
    const spinBefore = dir.getSnapshot().amlRingSpinRad;
    for (let i = 0; i < 40; i++) dir.step(0.05);
    const amlSnap = dir.getSnapshot();
    expect(amlSnap.amlAlertIntensity).toBeGreaterThan(0.95);
    expect(amlSnap.flaggedCapsuleT).toBeGreaterThan(0.95);
    expect(amlSnap.amlRingSpinRad).not.toBe(spinBefore);
    expect(amlSnap.officer.rightShoulderX).toBeLessThan(-0.9);

    // Phase 4: TIPS Finality -> Emerald Finality Seal Crown illuminates & pulses
    dir.setPhase('TIPS_FINALITY', true);
    for (let i = 0; i < 40; i++) dir.step(0.05);
    const finSnap = dir.getSnapshot();
    expect(finSnap.finalityWeight).toBeGreaterThan(0.95);
    expect(finSnap.finalityCrownIntensity).toBeGreaterThan(0.95);
    expect(finSnap.shuttleEmeraldMix).toBeGreaterThan(0.9);
    expect(finSnap.finalityPulsePhase).toBeGreaterThanOrEqual(0);
    expect(finSnap.finalityPulsePhase).toBeLessThan(1);
  });

  it('maintains natural eye-blink duty cycle (eyes wide open >90% of frames)', () => {
    const dir = new ClearingActivityDirector('PACS008_INGEST', false);
    let openFrames = 0;
    let blinkFrames = 0;
    for (let i = 0; i < 200; i++) {
      const snap = dir.step(0.04);
      expect(snap.officer.blinkClose).toBeGreaterThanOrEqual(0);
      expect(snap.officer.blinkClose).toBeLessThanOrEqual(1);
      if (snap.officer.blinkClose === 0) {
        openFrames += 1;
      } else {
        blinkFrames += 1;
      }
    }
    expect(openFrames).toBeGreaterThan(180);
    expect(blinkFrames).toBeGreaterThan(0);
  });

  it('enforces Wave 18 AAA guards: 0 PointLights, back-tilted hair, bilingual EN/VI labels, 0 emojis, 0 SAST', () => {
    const actorsSrc = readWeb('src/graphics/livingClearingActors.ts');
    const sceneSrc = readWeb('src/graphics/frankfurtSepaScene.ts');
    const directorSrc = readWeb('src/engines/clearingActivityDirector.ts');
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    // ZERO PointLights across 3D graphics
    expect(actorsSrc).not.toContain('PointLight');
    expect(sceneSrc).not.toContain('PointLight');

    // Hair dome strictly back-tilted so front face (+Z) is 100% open & bright
    expect(actorsSrc).toMatch(/Math\.PI\s*\*\s*0\.4[0-9]/);
    expect(actorsSrc).toMatch(/hairCap\.rotation\.x\s*=\s*-0\.[56]/);
    expect(actorsSrc).toMatch(/hairCap\.position\.set\(0,\s*0\.036,\s*-0\.058\)/);

    // Bilingual EN/VI choreography labels present & strictly emoji-free
    expect(TRANSLATIONS.en.director.phase1).toContain('pacs.008');
    expect(TRANSLATIONS.en.director.phase3).toContain('AML');
    expect(TRANSLATIONS.vi.director.phase1).toContain('ISO 20022');
    expect(TRANSLATIONS.vi.director.phase4).toContain('Thanh Toán');

    for (const blob of [actorsSrc, directorSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain('dangerouslySetInnerHTML');
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });
});
