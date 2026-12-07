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

describe('Wave 21B ClimateActivityDirector — Context-Authentic Non-Human Offshore Choreography', () => {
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

  it('Phase 1 (approach): H145 flies HAPI emerald glide-slope while crane slews safe-clear & SOV approaches', () => {
    const dir = new ClimateActivityDirector({ initialPhase: 'approach', autoCycle: false });
    advanceSeconds(dir, 1.4, 0.04);
    const s = dir.getSnapshot();

    expect(s.phase).toBe('approach');
    expect(s.heliPosY).toBeGreaterThan(HELIPAD_DECK_TOP_Y + 1.5);
    expect(s.heliAltitudeAbovePad).toBeGreaterThan(1.5);
    expect(s.heliLandedFlush).toBe(false);
    expect(s.heliMainRotorRpmNorm).toBeGreaterThan(0.9);
    expect(s.heliLandingLightIntensity).toBeGreaterThan(0.8);

    // Offshore knuckle-boom crane automatically slewed forward-port clear of helipad & SCADA/LiDAR mast
    expect(s.craneMode).toBe('heli_clear');
    expect(s.craneSlewYawRad).toBeLessThan(-0.45);
    // HAPI optical glide-slope beacon actively guiding approach
    expect(s.hapiMode).toBe('glide_active');
    expect(s.hapiGlideBeamOpacity).toBeGreaterThan(0.75);
    // Autonomous DP2 SOV steaming cleanly toward starboard jacket with live wake
    expect(s.sovMode).toBe('approaching');
    expect(s.sovWakeIntensity).toBeGreaterThan(0.65);
    expect(s.sovGangwayLocked).toBe(false);
    expect(s.helipadRingColorMode).toBe('approach_green');
  });

  it('Phase 2 (touchdown): H145 lands FLUSH on helipad within 0.6s while crane stows clear & SOV locks W2W gangway', () => {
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

    expect(s.craneMode).toBe('stowed_clear');
    expect(s.craneSlewYawRad).toBeLessThan(-0.6);
    expect(s.hapiMode).toBe('deck_locked');
    expect(s.hapiGlideBeamOpacity).toBeLessThan(0.4); // Dimmed to eliminate glare on deck
    expect(s.sovMode).toBe('w2w_docked');
    expect(s.sovGangwayExtend).toBeGreaterThan(0.92);
    expect(s.sovGangwayLocked).toBe(true);
    expect(s.helipadRingColorMode).toBe('touchdown_lock');
  });

  it('Phase 3 (gale_feather): turbines feather, crane locks storm-cradle, anemometer surges & SOV backs off seaward', () => {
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

    expect(s.craneMode).toBe('storm_cradle');
    expect(s.craneBeaconAlert).toBe(true);
    expect(s.craneMainBoomPitchRad).toBeLessThan(0.3);
    expect(s.hapiMode).toBe('deck_closed_amber');
    expect(s.hapiGlideBeamOpacity).toBeLessThan(0.05);
    expect(s.anemometerSpinNorm).toBeGreaterThan(2.2);
    expect(s.lidarScanSpinNorm).toBeGreaterThan(1.7);
    expect(s.sovMode).toBe('storm_standoff');
    expect(s.sovGangwayExtend).toBeLessThan(0.05);
    expect(s.sovGangwayLocked).toBe(false);
    expect(s.sovPosX).toBeGreaterThan(10.5);
    expect(s.helipadRingColorMode).toBe('gale_amber');
  });

  it('Phase 4 (clean_dispatch): emerald halo blooms, HVDC pulses surge, crane hoists cargo & H145 lifts off on patrol', () => {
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

    // Helideck clear -> pedestal crane slews starboard toward SOV cargo deck to hoist HVDC spares!
    expect(s.craneMode).toBe('cargo_transfer');
    expect(s.craneSlewYawRad).toBeGreaterThan(0.4);
    expect(s.craneHoistDropM).toBeGreaterThan(1.0);
    expect(s.hapiMode).toBe('departure_clear');
    expect(s.sovMode).toBe('dp2_standby');
    expect(s.sovGangwayLocked).toBe(true);
    expect(s.helipadRingColorMode).toBe('clean_emerald');
  });

  it('obeys prefers-reduced-motion cleanly by zeroing SOV maritime heave/pitch/roll', () => {
    const live = new ClimateActivityDirector({ initialPhase: 'gale_feather', autoCycle: false });
    let sawHeave = false;
    for (let i = 0; i < 60; i++) {
      live.step(0.04);
      if (Math.abs(live.getSnapshot().sovHeaveY) > 0.1) {
        sawHeave = true;
      }
    }
    expect(sawHeave).toBe(true);

    const reduced = new ClimateActivityDirector({
      initialPhase: 'approach',
      autoCycle: false,
      reducedMotion: true,
    });
    reduced.setPhase('touchdown');
    reduced.step(0.02);
    expect(reduced.getSnapshot().sovHeaveY).toBe(0);
    expect(reduced.getSnapshot().sovPitchRad).toBe(0);
    expect(reduced.getSnapshot().sovRollRad).toBe(0);
    expect(reduced.getSnapshot().heliLandedFlush).toBe(true);
    expect(reduced.getSnapshot().sovGangwayLocked).toBe(true);
  });

  it('removes 100% of cartoon human engineer meshes while preserving ZERO PointLights, emojis, or backdrop-filter', () => {
    expect(Object.keys(COPY.en.director.phases)).toEqual(Object.keys(COPY.vi.director.phases));
    expect(COPY.en.director.phases.touchdown).toContain('Touchdown');
    expect(COPY.vi.director.phases.touchdown).toContain('HVDC');
    expect(COPY.en.director.tourStops.hvdc_crane_sov.toLowerCase()).not.toContain('engineer');
    expect(COPY.vi.director.tourStops.hvdc_crane_sov.toLowerCase()).not.toContain('kỹ sư');

    // Regression guard: zero cartoon human engineer geometry remains in Wave 21B!
    expect(livingActorsRaw).not.toMatch(/buildOffshoreEngineer|engineerRoot|engineerHead|engineerEyesGroup/);
    expect(directorRaw).not.toMatch(/engineerBodyYawRad|engineerWandMode|engineerBlinkScaleY/);

    const sourcesToAudit = [livingActorsRaw, directorRaw, sceneEngineRaw, stageRaw, indexCssRaw];
    const emojiRe = /[\u2600-\u27BF\u{1F300}-\u{1FAFF}]/u;
    for (const src of sourcesToAudit) {
      expect(src).not.toMatch(/new\s+THREE\.PointLight\b/);
      expect(src).not.toMatch(/backdrop-filter\s*:/);
      expect(emojiRe.test(src)).toBe(false);
    }
  });
});
