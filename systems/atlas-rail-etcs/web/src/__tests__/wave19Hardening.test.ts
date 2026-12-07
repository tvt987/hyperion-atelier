import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clampAlpineOrbitCamera,
  sampleGotthardHeight,
} from '../engine/alpineCorridor3dEngine';
import {
  computeTractionAcousticProfile,
  ETCS_CHIME_SPECS,
  RailAudioFoleyEngine,
} from '../engine/railAudioFoley';
import {
  advanceRailTourStopInPlace,
  clampTourDt,
  createInitialRailTourState,
  evaluateRailTourCamera,
  getRailTourStop,
  MAX_TOUR_DT_SEC,
  RAIL_TOUR_STOPS,
  stepRailTourInPlace,
  type RailTourCameraTarget,
} from '../engine/railCinematicTour';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = path.resolve(__dirname, '..', '..');
const readWeb = (rel: string) => fs.readFileSync(path.resolve(WEB_ROOT, rel), 'utf8');

describe('Wave 19E Zero-Lag & Bundle / Preload Hygiene', () => {
  it('excludes ProjectDocsDrawer, workbench-deep, and heavy secondary chunks from modulePreload', () => {
    const viteCfg = readWeb('vite.config.ts');
    expect(viteCfg).toContain('modulePreload');
    expect(viteCfg).toContain('resolveDependencies');
    expect(viteCfg).toContain("dep.includes('ProjectDocsDrawer')");
    expect(viteCfg).toContain("dep.includes('workbench-deep')");
    expect(viteCfg).toContain("dep.includes('three-vendor')");
    expect(viteCfg).toContain("dep.includes('graphics-aaa')");
    expect(viteCfg).toContain("'etcs-core'");
    expect(viteCfg).toContain('railAudioFoley');
    expect(viteCfg).toContain('railCinematicTour');
  });

  it('uses BasicShadowMap at 512px on SwiftShader, zero 2048 shadow maps, and startTransition + useDeferredValue', () => {
    const runtimeSrc = readWeb('src/graphics/studioStageRuntime.ts');
    const engineSrc = readWeb('src/engine/alpineCorridor3dEngine.ts');
    const appSrc = readWeb('src/App.tsx');
    const sceneSrc = readWeb('src/components/CorridorScene3D.tsx');
    const cssSrc = readWeb('src/index.css');

    expect(runtimeSrc).toContain('THREE.BasicShadowMap');
    expect(runtimeSrc).toContain('shadowMapSize: 512');
    expect(runtimeSrc).not.toContain('2048');
    expect(engineSrc).not.toContain('2048');

    expect(appSrc).toContain('startTransition');
    expect(appSrc).toContain('useDeferredValue');
    expect(appSrc).toContain('applyConfigUpdate');
    expect(appSrc).toContain('audioSuppressed={docsOpen || showShortcuts}');

    expect(sceneSrc).toContain('data-testid="btn-cinematic-tour"');
    expect(sceneSrc).toContain('data-testid="btn-audio-foley"');
    expect(cssSrc).not.toContain('backdrop-filter');
  });

  it('provides concise bilingual EN & VI labels for Guided Tour and Procedural Audio controls', () => {
    expect(TRANSLATIONS.en.tour.button).toBe('Tour');
    expect(TRANSLATIONS.en.audio.soundOff).toBe('Sound: OFF');
    expect(TRANSLATIONS.en.audio.soundOn).toBe('Sound: ON');
    expect(TRANSLATIONS.vi.tour.button).toBe('Tham Quan');
    expect(TRANSLATIONS.vi.audio.soundOff).toBe('Âm: TẮT');
    expect(TRANSLATIONS.vi.audio.soundOn).toBe('Âm: BẬT');
    expect(Object.keys(TRANSLATIONS.en.tour.stops)).toHaveLength(4);
    expect(Object.keys(TRANSLATIONS.vi.tour.stops)).toHaveLength(4);
    expect(TRANSLATIONS.en.tour.stops.signalGantry).toContain('SBB RBC Signal Gantry');
    expect(TRANSLATIONS.en.tour.stops.signalGantry).toContain('Eurobalise');
    expect(TRANSLATIONS.vi.tour.stops.signalGantry).toContain('Giàn Tín Hiệu SBB RBC');
    expect(TRANSLATIONS.vi.tour.stops.signalGantry).toContain('Eurobalise');
    expect(JSON.stringify(TRANSLATIONS.en.tour.stops).toLowerCase()).not.toContain('engineer');
    expect(JSON.stringify(TRANSLATIONS.vi.tour.stops).toLowerCase()).not.toContain('kỹ sư');
  });
});

describe('Wave 19E 4-Stop Guided Cinematic Tour Kinematics', () => {
  it('defines 4 ordered Swiss Gotthard tour stops mapped cleanly to choreography phases', () => {
    expect(RAIL_TOUR_STOPS).toHaveLength(4);
    expect(RAIL_TOUR_STOPS.map((s) => s.id)).toEqual([
      'viaduct-bullet',
      'signal-gantry',
      'drone-portal',
      'corridor-panorama',
    ]);
    expect(RAIL_TOUR_STOPS.map((s) => s.suggestedPhase)).toEqual([
      'cruise',
      'balise-handover',
      'auto-brake',
      'clear-block',
    ]);
  });

  it('strictly clamps dt to [0, 0.05] and rejects invalid deltas', () => {
    expect(clampTourDt(-0.5)).toBe(0);
    expect(clampTourDt(0)).toBe(0);
    expect(clampTourDt(Number.NaN)).toBe(0);
    expect(clampTourDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampTourDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampTourDt(1.5)).toBe(MAX_TOUR_DT_SEC);
  });

  it('cycles deterministically across all 4 stops when active and remains stationary when inactive', () => {
    const idle = createInitialRailTourState(false, 0);
    const idleRes = stepRailTourInPlace(idle, 0.05, false);
    expect(idleRes.stopChanged).toBe(false);
    expect(idle.stopElapsedSec).toBe(0);

    const active = createInitialRailTourState(true, 0);
    const visited = new Set<string>([getRailTourStop(active.stopIndex).id]);
    let transitions = 0;
    const totalSteps = Math.ceil(28 / 0.05);
    for (let i = 0; i < totalSteps; i++) {
      const res = stepRailTourInPlace(active, 0.05, false);
      if (res.stopChanged) {
        transitions += 1;
        visited.add(res.stop.id);
      }
    }
    expect(visited.size).toBe(4);
    expect(transitions).toBeGreaterThanOrEqual(4);

    // Manual stop advancement wraps cleanly 3 -> 0
    const wrapState = createInitialRailTourState(true, 3);
    const wrapped = advanceRailTourStopInPlace(wrapState);
    expect(wrapped.id).toBe('viaduct-bullet');
    expect(wrapState.stopIndex).toBe(0);
  });

  it('evaluates smooth finite camera positions and dynamic train / drone tracking with zero allocations', () => {
    const out: RailTourCameraTarget = {
      posX: 0,
      posY: 0,
      posZ: 0,
      lookX: 0,
      lookY: 0,
      lookZ: 0,
    };

    for (let idx = 0; idx < RAIL_TOUR_STOPS.length; idx++) {
      const st = createInitialRailTourState(true, idx);
      st.stopElapsedSec = 2.0;
      const res = evaluateRailTourCamera(st, 12.0, 14.0, 9.8, 4.2, out);
      expect(res).toBe(out);
      expect(Number.isFinite(res.posX)).toBe(true);
      expect(Number.isFinite(res.posY)).toBe(true);
      expect(Number.isFinite(res.posZ)).toBe(true);
      expect(res.posY).toBeGreaterThan(5.0);
    }

    // Stop 1 (Viaduct & Bullet Train) tracks lead train longitudinal X
    const s1 = createInitialRailTourState(true, 0);
    const a = { ...evaluateRailTourCamera(s1, -24, 6, 10, 5, out) };
    const b = { ...evaluateRailTourCamera(s1, 24, 6, 10, 5, out) };
    expect(b.lookX).toBeGreaterThan(a.lookX);

    // Stop 3 (Heli-Drone & Portal) responds dynamically to live Heli-Drone coordinates
    const s3 = createInitialRailTourState(true, 2);
    const d1 = { ...evaluateRailTourCamera(s3, 0, -4, 9.2, 3.0, out) };
    const d2 = { ...evaluateRailTourCamera(s3, 0, 22, 11.2, 6.5, out) };
    expect(d2.lookX).toBeGreaterThan(d1.lookX);
    expect(d2.lookZ).toBeGreaterThan(d1.lookZ);
  });
});

describe('Wave 19E Procedural Web Audio Foley & Headless Fallback', () => {
  it('starts muted by default and degrades cleanly when AudioContext is unavailable', () => {
    const foley = new RailAudioFoleyEngine();
    expect(foley.isEnabled).toBe(false);
    expect(foley.isAudible).toBe(false);

    // In Node/Vitest without Web Audio API, opt-in returns false cleanly with 0 thrown errors
    const activated = foley.setEnabled(true);
    expect(activated).toBe(false);
    expect(foley.isEnabled).toBe(false);
    expect(foley.playEtcsChime('handover')).toBe(false);

    expect(() => {
      foley.updateTelemetry({
        cruiseSpeedKmh: 300,
        speedRatio: 1.0,
        brakingIntensity: 0.9,
        phase: 'auto-brake',
        isPlaying: true,
        balisePulseEnergy: 0.92,
      });
      foley.setSuppressed(true);
      foley.setSuppressed(false);
      foley.dispose();
      foley.dispose();
    }).not.toThrow();
  });

  it('computes speed-pitched 25kV traction harmonics, regenerative braking sweep & Swiss ETCS chimes', () => {
    const slow = computeTractionAcousticProfile(140, 1.0, 0.05, true);
    const fast = computeTractionAcousticProfile(320, 1.0, 0.05, true);
    const braking = computeTractionAcousticProfile(300, 0.35, 0.95, true);
    const paused = computeTractionAcousticProfile(300, 1.0, 0.2, false);

    expect(fast.mainsHumHz).toBe(50);
    expect(fast.tractionBaseHz).toBeGreaterThan(slow.tractionBaseHz);
    expect(fast.tractionHarmonicHz).toBeCloseTo(fast.tractionBaseHz * 1.5, 4);
    expect(fast.railFilterHz).toBeGreaterThan(slow.railFilterHz);

    expect(braking.regenGain).toBeGreaterThan(fast.regenGain * 10);
    expect(braking.regenSweepHz).toBeGreaterThan(240);
    expect(braking.regenSweepHz).toBeLessThan(650);

    expect(paused.effectiveSpeedKmh).toBe(0);
    expect(paused.railGain).toBeLessThan(0.001);

    // Swiss two-tone ETCS chimes: ascending handover/clear, descending EBI alert
    expect(ETCS_CHIME_SPECS.handover.secondHz).toBeGreaterThan(ETCS_CHIME_SPECS.handover.firstHz);
    expect(ETCS_CHIME_SPECS.clear.secondHz).toBeGreaterThan(ETCS_CHIME_SPECS.clear.firstHz);
    expect(ETCS_CHIME_SPECS.ebi.secondHz).toBeLessThan(ETCS_CHIME_SPECS.ebi.firstHz);

    // Auto-silence lifecycle hooks present in source
    const audioSrc = readWeb('src/engine/railAudioFoley.ts');
    expect(audioSrc).toContain('tvt:pause-bg-webgl');
    expect(audioSrc).toContain('visibilitychange');
    expect(audioSrc).toContain('document.hidden');
  });
});

describe('Wave 22 360-Degree Alpine Terrain Clearance & Silky CAD Camera Guard', () => {
  it('lifts 360-degree camera orbits above Gotthard East massif, North ridge & tunnel portal masonry', () => {
    // Rear-East orbit over Gotthard granite massif: camera must glide above the slope, never clip inside
    const eastSlopeY = sampleGotthardHeight(105, 0);
    const eastClamped = clampAlpineOrbitCamera(105, 8.0, 0, 17, 5.4, -5);
    expect(eastClamped.camY).toBeGreaterThanOrEqual(eastSlopeY + 3.4);

    // North Alpine peaks clearance
    const northSlopeY = sampleGotthardHeight(10, -110);
    const northClamped = clampAlpineOrbitCamera(10, 6.0, -110, 0, 4, 0);
    expect(northClamped.camY).toBeGreaterThanOrEqual(northSlopeY + 3.4);

    // Gotthard Portal masonry headwall clearance zone
    const portalClamped = clampAlpineOrbitCamera(60, 4.0, 4.0, 20, 4, 0);
    expect(portalClamped.camY).toBeGreaterThanOrEqual(14.5);

    // Runaway right-drag pan targets stay safely bounded inside Gotthard viaduct corridor
    const panClamped = clampAlpineOrbitCamera(-28, 12, 42, 400, -90, 220);
    expect(panClamped.targetX).toBe(62);
    expect(panClamped.targetY).toBe(-8);
    expect(panClamped.targetZ).toBe(34);
  });

  it('wires ground-plane panning, pinch-to-zoom, contextmenu guard & touch-action: none while preserving Rule 12', () => {
    const engineSrc = readWeb('src/engine/alpineCorridor3dEngine.ts');
    const cssSrc = readWeb('src/index.css');
    expect(engineSrc).toContain('this.controls.enablePan = true');
    expect(engineSrc).toContain('this.controls.screenSpacePanning = false');
    expect(engineSrc).toContain('this.controls.enableZoom = false');
    expect(engineSrc).toContain("dom.addEventListener('contextmenu', this.handleContextMenu)");
    expect(engineSrc).toContain('lastPinchDistance');
    expect(cssSrc).toContain('touch-action: none');
  });
});
