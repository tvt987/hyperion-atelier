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
    expect(amlSnap.prism.interlockFlare).toBe(1);
    expect(amlSnap.prism.consoleScreenMode).toBe('AML_HOLD');
    // Clean rail & interbank transfers continue bypassing rapidly (<1.4s SLA) during Sanctions Hold
    expect(amlSnap.shuttleSpeed).toBeGreaterThan(1.3);
    expect(amlSnap.railShuttleSpeed).toBeGreaterThan(1.3);

    // Stays locked on AML_SCREEN when auto-cycle is OFF
    for (let i = 0; i < 200; i++) {
      dir.step(0.05);
    }
    expect(dir.getPhase()).toBe('AML_SCREEN');

    // Toggle auto-cycle back ON and advance via nextPhase()
    expect(dir.toggleAutoCycle()).toBe(true);
    expect(dir.nextPhase()).toBe('TIPS_FINALITY');
  });

  it('drives distinct Optical AML Prism, Rail-Shuttle, Mechanical Netting Press, and Finality Crown kinematics per phase', () => {
    const dir = new ClearingActivityDirector('PACS008_INGEST', false);

    // Phase 1: Rail-Shuttle Ingestion -> wide open netting press jaws + active escapement oscillation
    for (let i = 0; i < 20; i++) dir.step(0.05);
    const ingestSnap = dir.getSnapshot();
    expect(ingestSnap.railShuttleSpeed).toBeGreaterThan(1.1);
    expect(ingestSnap.nettingPress.jawClosure).toBeLessThan(0.2);
    expect(ingestSnap.prism.interlockFlare).toBeLessThan(0.05);

    // Phase 2: Mechanical Netting Press -> hydraulic platen descends, jaws compress inward, gears spin, escapement damps to 0.00 EUR
    dir.setPhase('LIQUIDITY_NET', true);
    const gearBefore = dir.getSnapshot().nettingPress.gearSpinRad;
    for (let i = 0; i < 40; i++) dir.step(0.05);
    const netSnap = dir.getSnapshot();
    expect(netSnap.nettingWeight).toBeGreaterThan(0.95);
    expect(netSnap.shuttleGoldMix).toBeGreaterThan(0.9);
    expect(netSnap.nettingPress.jawClosure).toBeGreaterThan(0.9);
    expect(netSnap.nettingPress.platenDrop).toBeGreaterThan(0.65);
    expect(netSnap.nettingPress.compressionRingScale).toBeLessThan(0.65);
    expect(netSnap.nettingPress.gearSpinRad).not.toBe(gearBefore);
    expect(Math.abs(netSnap.nettingPress.escapementTiltRad)).toBeLessThan(0.03);

    // Phase 3: Optical AML Prism Scan -> interlock beam flares, prism vernier & shield rings spin briskly, crimson capsule held
    dir.setPhase('AML_SCREEN', true);
    const spinBefore = dir.getSnapshot().amlRingSpinRad;
    const vernierBefore = dir.getSnapshot().prism.vernierCounterSpinRad;
    for (let i = 0; i < 40; i++) dir.step(0.05);
    const amlSnap = dir.getSnapshot();
    expect(amlSnap.amlAlertIntensity).toBeGreaterThan(0.95);
    expect(amlSnap.flaggedCapsuleT).toBeGreaterThan(0.95);
    expect(amlSnap.amlRingSpinRad).not.toBe(spinBefore);
    expect(amlSnap.prism.vernierCounterSpinRad).not.toBe(vernierBefore);
    expect(amlSnap.prism.interlockFlare).toBeGreaterThan(0.95);

    // Phase 4: TARGET2/TIPS Finality -> Emerald Finality Seal Crown illuminates & pulses, shuttles shift emerald
    dir.setPhase('TIPS_FINALITY', true);
    for (let i = 0; i < 40; i++) dir.step(0.05);
    const finSnap = dir.getSnapshot();
    expect(finSnap.finalityWeight).toBeGreaterThan(0.95);
    expect(finSnap.finalityCrownIntensity).toBeGreaterThan(0.95);
    expect(finSnap.shuttleEmeraldMix).toBeGreaterThan(0.9);
    expect(finSnap.finalityPulsePhase).toBeGreaterThanOrEqual(0);
    expect(finSnap.finalityPulsePhase).toBeLessThan(1);
    expect(Math.abs(finSnap.nettingPress.escapementTiltRad)).toBeLessThan(0.02);
  });

  it('enforces Wave 21D non-human instrument craft & zero human remnants across 3D actors, tour, i18n, and docs', () => {
    const actorsSrc = readWeb('src/graphics/livingClearingActors.ts');
    const sceneSrc = readWeb('src/graphics/frankfurtSepaScene.ts');
    const directorSrc = readWeb('src/engines/clearingActivityDirector.ts');
    const tourSrc = readWeb('src/engines/sepaGuidedTour.ts');
    const docsAll = [
      readWeb('docs/01-project-overview.md'),
      readWeb('docs/02-user-guide.md'),
      readWeb('docs/03-tech-architecture.md'),
      readWeb('docs/04-engineering-skills.md'),
    ].join('\n');
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    // ZERO PointLights across 3D graphics
    expect(actorsSrc).not.toContain('PointLight');
    expect(sceneSrc).not.toContain('PointLight');

    // ZERO cartoon human figures, anatomy meshes, or Officer/Operator/Banker remnants anywhere
    const forbiddenHumanRe =
      /\b(officerRoot|torsoGroup|headGroup|leftEyelid|rightEyelid|hairCap|blazerMat|skinMat|smileArc|OFFICER_DESK|OfficerPoseKinematics|CLEARING OFFICER|ECB Officer|Chuyên viên ECB|Chuyên Viên & Bàn)\b/i;
    for (const blob of [actorsSrc, sceneSrc, directorSrc, tourSrc, JSON.stringify(TRANSLATIONS), docsAll]) {
      expect(blob).not.toMatch(forbiddenHumanRe);
    }

    // All 3 bespoke non-human Frankfurt clearing instruments exist with InstancedMesh hardware craft
    expect(actorsSrc).toContain('OPTICAL AML PRISM');
    expect(actorsSrc).toContain('MULTILATERAL NETTING PRESS');
    expect(actorsSrc).toContain('sampleClearingRailLoop');
    expect(actorsSrc).toContain('buildToothedGearGeometry');
    expect(actorsSrc).toContain('pressGearsInstanced');
    expect(actorsSrc).toContain('vernierPinsInstanced');
    expect(actorsSrc).toContain('stanchionsInstanced');
    expect(actorsSrc).toContain('prismInterlockBeamMesh');

    // Bilingual EN/VI choreography labels present & strictly emoji-free
    expect(TRANSLATIONS.en.director.phase1).toContain('Rail-Shuttle');
    expect(TRANSLATIONS.en.director.phase2).toContain('Netting Press');
    expect(TRANSLATIONS.en.director.phase3).toContain('AML Prism');
    expect(TRANSLATIONS.en.director.phase4).toContain('TARGET2');
    expect(TRANSLATIONS.vi.director.phase1).toContain('ISO 20022');
    expect(TRANSLATIONS.vi.director.phase2).toContain('Máy Ép');
    expect(TRANSLATIONS.vi.director.phase3).toContain('Lăng Kính');
    expect(TRANSLATIONS.vi.director.phase4).toContain('TARGET2');

    for (const blob of [actorsSrc, directorSrc, tourSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain('dangerouslySetInnerHTML');
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });
});
