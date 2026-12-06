import { describe, expect, it } from 'vitest';
import livingActorsRaw from '../graphics/livingClimateActors.ts?raw';
import directorRaw from './climateActivityDirector.ts?raw';
import sceneEngineRaw from './heliosSceneEngine.ts?raw';
import stageRaw from '../components/HeliosClimateStage3D.tsx?raw';
import indexCssRaw from '../index.css?raw';
import {
  CLIMATE_ACTIVITY_PHASES,
  ClimateActivityDirector,
  HELIPAD_CENTER_X,
  HELIPAD_CENTER_Z,
  HELIPAD_DECK_TOP_Y,
  MAX_DIRECTOR_DT,
  clampDirectorDt,
  getNextClimatePhase,
} from './climateActivityDirector';
import { COPY } from '../data/i18n';

function advanceSeconds(director: ClimateActivityDirector, totalSec: number, stepDt = 0.04): number {
  let transitions = 0;
  const steps = Math.ceil(totalSec / stepDt);
  for (let i = 0; i < steps; i++) {
    if (director.step(stepDt)) {
      transitions += 1;
    }
  }
  return transitions;
}

describe('Wave 18 ClimateActivityDirector — 4-Phase Living World Choreography', () => {
  it('exposes all 4 ordered phases and wraps cleanly in getNextClimatePhase', () => {
    expect(CLIMATE_ACTIVITY_PHASES).toEqual([
      'approach',
      'touchdown',
      'gale_feather',
      'clean_dispatch',
    ]);
    expect(getNextClimatePhase('approach')).toBe('touchdown');
    expect(getNextClimatePhase('touchdown')).toBe('gale_feather');
    expect(getNextClimatePhase('gale_feather')).toBe('clean_dispatch');
    expect(getNextClimatePhase('clean_dispatch')).toBe('approach');
  });

  it('strictly clamps frame delta times to [0, MAX_DIRECTOR_DT = 0.05s]', () => {
    expect(clampDirectorDt(-1.2)).toBe(0);
    expect(clampDirectorDt(0)).toBe(0);
    expect(clampDirectorDt(Number.NaN)).toBe(0);
    expect(clampDirectorDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDirectorDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampDirectorDt(0.75)).toBe(MAX_DIRECTOR_DT);
    expect(MAX_DIRECTOR_DT).toBe(0.05);

    const dir = new ClimateActivityDirector({ initialPhase: 'approach', autoCycle: false });
    dir.step(5.0); // Massive frame spike must clamp to 0.05s!
    expect(dir.getSnapshot().simTimeSec).toBeCloseTo(0.05, 6);
    expect(dir.getSnapshot().phaseElapsedSec).toBeCloseTo(0.05, 6);
  });

  it('auto-cycles sequentially across all 4 phases and stops advancing when autoCycle is disabled', () => {
    const dir = new ClimateActivityDirector({
      initialPhase: 'approach',
      autoCycle: true,
      phaseDurationSec: 2.0,
    });
    expect(dir.getPhase()).toBe('approach');

    const seen = new Set([dir.getPhase()]);
    for (let cycle = 0; cycle < 4; cycle++) {
      advanceSeconds(dir, 2.05, 0.05);
      seen.add(dir.getPhase());
    }
    expect(seen.size).toBe(4);
    expect(dir.getPhase()).toBe('approach');

    // Disabling autoCycle freezes phase progression cleanly
    dir.setAutoCycle(false);
    expect(dir.isAutoCycle()).toBe(false);
    const transitions = advanceSeconds(dir, 6.0, 0.05);
    expect(transitions).toBe(0);
    expect(dir.getPhase()).toBe('approach');
  });

  it('Phase 1 (approach): helicopter flies elevated banked approach while engineer waves marshaling wands', () => {
    const dir = new ClimateActivityDirector({ initialPhase: 'approach', autoCycle: false });
    advanceSeconds(dir, 1.2, 0.04);
    const s = dir.getSnapshot();

    expect(s.phase).toBe('approach');
    expect(s.heliPosY).toBeGreaterThan(HELIPAD_DECK_TOP_Y + 1.5);
    expect(s.heliAltitudeAbovePad).toBeGreaterThan(1.5);
    expect(s.heliLandedFlush).toBe(false);
    expect(s.heliMainRotorRpmNorm).toBeGreaterThan(0.9);
    expect(s.heliLandingLightIntensity).toBeGreaterThan(0.8);
    expect(s.engineerWandMode).toBe('marshal');
    expect(s.engineerLeftArmRoll).toBeLessThan(-1.8); // Open-V wide outward marshaling (clear of face!)
    expect(s.engineerRightArmRoll).toBeGreaterThan(1.8);
    expect(s.helipadRingColorMode).toBe('approach_green');
  });

  it('Phase 2 (touchdown): helicopter lands FLUSH on glowing green H helipad within 0.6s', () => {
    const dir = new ClimateActivityDirector({ initialPhase: 'approach', autoCycle: false });
    advanceSeconds(dir, 0.8, 0.04);

    dir.setPhase('touchdown');
    advanceSeconds(dir, 0.65, 0.04);
    const s = dir.getSnapshot();

    expect(s.phase).toBe('touchdown');
    expect(s.heliLandedFlush).toBe(true);
    expect(s.heliPosY).toBeCloseTo(HELIPAD_DECK_TOP_Y, 2);
    expect(s.heliPosX).toBeCloseTo(HELIPAD_CENTER_X, 1);
    expect(s.heliPosZ).toBeCloseTo(HELIPAD_CENTER_Z, 1);
    expect(s.heliAltitudeAbovePad).toBeLessThanOrEqual(0.025);
    expect(Math.abs(s.heliPitchRad)).toBeLessThan(0.03);
    expect(Math.abs(s.heliRollRad)).toBeLessThan(0.03);
    expect(s.heliMainRotorRpmNorm).toBeLessThan(0.65); // Spooling smoothly down to ground idle
    expect(s.engineerWandMode).toBe('confirm');
    expect(s.helipadRingColorMode).toBe('touchdown_lock');
  });

  it('Phase 3 (gale_feather): turbines pitch-feather & decelerate while amber gale streaks sweep across park', () => {
    const dir = new ClimateActivityDirector({ initialPhase: 'gale_feather', autoCycle: false });
    advanceSeconds(dir, 1.4, 0.04);
    const s = dir.getSnapshot();

    expect(s.phase).toBe('gale_feather');
    expect(s.heliLandedFlush).toBe(true);
    expect(s.heliPosY).toBeCloseTo(HELIPAD_DECK_TOP_Y, 3);
    expect(s.turbineBladeFeatherNorm).toBeGreaterThan(0.9);
    expect(s.turbineSpinMultiplier).toBeLessThan(0.2);
    expect(s.galeStreakOpacity).toBeGreaterThan(0.75);
    expect(s.galeWindSpeedFactor).toBeGreaterThan(2.0);
    expect(s.hvdcPulseSpeed).toBeLessThan(0.25);
    expect(s.helipadRingColorMode).toBe('gale_amber');
    expect(s.engineerWandMode).toBe('alert');
  });

  it('Phase 4 (clean_dispatch): emerald net-zero halo blooms, HVDC pulses surge, turbines peak & chopper patrols', () => {
    const dir = new ClimateActivityDirector({ initialPhase: 'touchdown', autoCycle: false });
    advanceSeconds(dir, 0.8, 0.04);

    dir.setPhase('clean_dispatch');
    advanceSeconds(dir, 1.8, 0.04);
    const s = dir.getSnapshot();

    expect(s.phase).toBe('clean_dispatch');
    expect(s.cleanHaloOpacity).toBeGreaterThan(0.85);
    expect(s.hvdcPulseSpeed).toBeGreaterThan(0.85);
    expect(s.hvdcPulseIntensity).toBeGreaterThan(0.9);
    expect(s.turbineSpinMultiplier).toBeGreaterThan(1.15);
    expect(s.turbineBladeFeatherNorm).toBeLessThan(0.05);
    expect(s.galeStreakOpacity).toBeLessThan(0.05);
    expect(s.heliPosY).toBeGreaterThan(HELIPAD_DECK_TOP_Y + 1.8);
    expect(s.helipadRingColorMode).toBe('clean_emerald');
    expect(s.engineerWandMode).toBe('dispatch');
  });

  it('obeys prefers-reduced-motion cleanly and supports natural engineer blink cycle', () => {
    const live = new ClimateActivityDirector({ initialPhase: 'touchdown', autoCycle: false });
    let sawBlink = false;
    for (let i = 0; i < 120; i++) {
      live.step(0.04);
      if (live.getSnapshot().engineerBlinkScaleY < 0.5) {
        sawBlink = true;
      }
    }
    expect(sawBlink).toBe(true);

    const reduced = new ClimateActivityDirector({
      initialPhase: 'approach',
      autoCycle: false,
      reducedMotion: true,
    });
    reduced.setPhase('touchdown');
    reduced.step(0.02);
    expect(reduced.getSnapshot().engineerBreathOffset).toBe(0);
    expect(reduced.getSnapshot().engineerBlinkScaleY).toBe(1.0);
    expect(reduced.getSnapshot().heliLandedFlush).toBe(true);
  });

  it('keeps bilingual EN/VI choreography labels complete with ZERO PointLights, emojis, or backdrop-filter', () => {
    expect(Object.keys(COPY.en.director.phases)).toEqual(Object.keys(COPY.vi.director.phases));
    expect(COPY.en.director.phases.touchdown).toContain('Touchdown');
    expect(COPY.vi.director.phases.touchdown).toContain('HVDC');

    const sourcesToAudit = [livingActorsRaw, directorRaw, sceneEngineRaw, stageRaw, indexCssRaw];
    const emojiRe = /[\u2600-\u27BF\u{1F300}-\u{1FAFF}]/u;
    for (const src of sourcesToAudit) {
      expect(src).not.toMatch(/new\s+THREE\.PointLight\b/);
      expect(src).not.toMatch(/backdrop-filter\s*:/);
      expect(emojiRe.test(src)).toBe(false);
    }
  });
});
