import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  DISH_VIADUCT_LOCK_AZIMUTH,
  SEISMIC_ACTIVITY_PHASES,
  SEISMIC_PHASE_SPECS,
  SHINKANSEN_CRUISE_SPEED,
  SeismicActivityDirector,
  VIADUCT_MAX_X,
  VIADUCT_MIN_X,
  getRecommendedClockForPhase,
} from './seismicActivityDirector';
import { DisposableRegistry, LivingSeismicActors } from '../graphics';
import { TRANSLATIONS } from '../i18n/translations';

describe('Wave 21B Living World Activity Director & Non-Human Telemetry Actors', () => {
  it('defines all 4 choreography phases with bilingual EN/VI labels and matched rupture clocks', () => {
    expect(SEISMIC_ACTIVITY_PHASES).toEqual([
      'transit',
      'eew_brake',
      'swave_dampen',
      'drone_inspect',
    ]);
    expect(TRANSLATIONS.en.viewport.livingWorld.phases.eew_brake).toContain('Brake');
    for (const phase of SEISMIC_ACTIVITY_PHASES) {
      expect(SEISMIC_PHASE_SPECS[phase].durationS).toBeGreaterThan(5);
      expect(TRANSLATIONS.en.viewport.livingWorld.phases[phase].length).toBeGreaterThan(4);
      expect(TRANSLATIONS.vi.viewport.livingWorld.phases[phase].length).toBeGreaterThan(4);
      expect(TRANSLATIONS.vi.viewport.livingWorld.phases[phase]).not.toBe(
        TRANSLATIONS.en.viewport.livingWorld.phases[phase],
      );
    }

    const t1 = getRecommendedClockForPhase('transit', 6.64, 11.39);
    const t2 = getRecommendedClockForPhase('eew_brake', 6.64, 11.39);
    const t3 = getRecommendedClockForPhase('swave_dampen', 6.64, 11.39);
    const t4 = getRecommendedClockForPhase('drone_inspect', 6.64, 11.39);
    expect(t1).toBeLessThan(6.64);
    expect(t2).toBeGreaterThan(6.64);
    expect(t2).toBeLessThan(11.39);
    expect(t3).toBeGreaterThan(11.39);
    expect(t4).toBeGreaterThan(t3);
  });

  it('clamps raw dt safely against negative, NaN, Infinity, and large tab-resume spikes', () => {
    const director = new SeismicActivityDirector('transit', false);
    const x0 = director.getSnapshot().train.shinkansenX;

    director.step(-1.5);
    director.step(Number.NaN);
    director.step(Number.POSITIVE_INFINITY);
    expect(director.getSnapshot().totalElapsedS).toBe(0);
    expect(director.getSnapshot().train.shinkansenX).toBe(x0);

    // Massive 10-second lag spike must clamp strictly to 0.05s
    const snap = director.step(10.0);
    expect(snap.totalElapsedS).toBeCloseTo(0.05, 5);
    expect(snap.train.shinkansenX - x0).toBeLessThanOrEqual(SHINKANSEN_CRUISE_SPEED * 0.05 + 1e-4);
    expect(snap.train.shinkansenX).toBeGreaterThanOrEqual(VIADUCT_MIN_X);
    expect(snap.train.shinkansenX).toBeLessThanOrEqual(VIADUCT_MAX_X);
  });

  it('locks JMA Borehole EEW dish onto viaduct, triggers Signal Gantry braking arcs, and halts Shinkansen cleanly', () => {
    const director = new SeismicActivityDirector('transit', false);
    for (let i = 0; i < 20; i++) director.step(0.04);
    expect(director.getSnapshot().train.shinkansenSpeed).toBeGreaterThan(4.0);
    expect(director.getSnapshot().train.eewBeaconsActive).toBe(false);
    expect(director.getSnapshot().train.signalGantryAlertActive).toBe(false);
    expect(director.getSnapshot().station.eewBroadcastActive).toBe(false);
    expect(director.getSnapshot().station.seismicLockState).toBe('nominal');

    director.setPhase('eew_brake');
    const onset = director.getSnapshot();
    expect(onset.train.eewBeaconsActive).toBe(true);
    expect(onset.train.signalGantryAlertActive).toBe(true);
    expect(onset.train.brakingArcsIntensity).toBeGreaterThan(0.85);
    expect(onset.train.brakeIntensity).toBeGreaterThan(0.8);
    expect(onset.station.eewBroadcastActive).toBe(true);
    expect(onset.station.seismicLockState).toBe('eew_broadcast');
    expect(onset.station.dishAzimuthRad).toBeCloseTo(DISH_VIADUCT_LOCK_AZIMUTH, 2);
    expect(onset.station.consoleStatusCode).toBe('EEW_SENT');

    // Step 2.0s of braking simulation — bullet train & shuttle must decelerate cleanly to 0
    for (let i = 0; i < 40; i++) director.step(0.05);
    const halted = director.getSnapshot();
    expect(halted.train.shinkansenSpeed).toBe(0);
    expect(halted.train.shinkansenSpeedKmh).toBe(0);
    expect(halted.train.shuttleSpeed).toBe(0);
    expect(halted.train.safeStopAchieved).toBe(true);
    expect(halted.train.signalGantryAlertActive).toBe(true);
    expect(halted.train.brakingArcsIntensity).toBeGreaterThan(0.7);
  });

  it('activates gold LRB dampers + S-Wave drone LiDAR sweep in Phase 3 and emerald all-clear in Phase 4', () => {
    const director = new SeismicActivityDirector('transit', false);

    director.setPhase('swave_dampen');
    for (let i = 0; i < 15; i++) director.step(0.05);
    const sSnap = director.getSnapshot();
    expect(sSnap.train.shinkansenSpeed).toBe(0);
    expect(sSnap.train.safeStopAchieved).toBe(true);
    expect(sSnap.train.signalGantryAlertActive).toBe(true);
    expect(sSnap.dampers.lrbGoldGlow).toBeGreaterThan(0.85);
    expect(sSnap.dampers.fixedAlertPulse).toBeGreaterThan(0.7);
    expect(sSnap.station.seismicLockState).toBe('seismic_lock');
    expect(sSnap.station.boreholeTelemetryLevelN).toBeGreaterThan(0.6);
    // Upgraded Quadcopter deploys active scanning LiDAR cone sweeping LRB skyscrapers during S-Wave
    expect(sSnap.drone.scanBeamActive).toBe(true);
    expect(sSnap.drone.scanBeamOpacity).toBeGreaterThan(0.5);

    director.setPhase('drone_inspect');
    for (let i = 0; i < 25; i++) director.step(0.05);
    const dSnap = director.getSnapshot();
    expect(dSnap.drone.scanBeamActive).toBe(true);
    expect(dSnap.drone.scanBeamOpacity).toBeGreaterThan(0.5);
    expect(dSnap.drone.beaconColorHex).toBe('#10b981');
    expect(dSnap.drone.scanBeamColorHex).toBe('#10b981');
    expect(dSnap.dampers.allClearEmeraldGlow).toBeGreaterThan(0.8);
    expect(dSnap.station.seismicLockState).toBe('all_clear');
    expect(dSnap.station.consoleStatusCode).toBe('ALL_CLEAR');
    expect(dSnap.train.signalGantryAlertActive).toBe(false);
  });

  it('supports Auto-Cycle across all 4 phases and disables Auto-Cycle on manual phase selection', () => {
    const director = new SeismicActivityDirector('transit', false);
    expect(director.autoCycle).toBe(false);
    expect(director.toggleAutoCycle()).toBe(true);

    const visited: string[] = [director.phase];
    for (let step = 0; step < 900; step++) {
      const snap = director.step(0.05);
      if (snap.phaseChangedThisStep) {
        visited.push(snap.phase);
      }
      if (visited.length >= 5) break;
    }

    expect(visited).toEqual([
      'transit',
      'eew_brake',
      'swave_dampen',
      'drone_inspect',
      'transit',
    ]);

    director.setPhase('eew_brake', true);
    expect(director.autoCycle).toBe(false);
    expect(director.phase).toBe('eew_brake');
  });

  it('builds context-authentic non-human LivingSeismicActors with ZERO PointLights, ZERO human figures, and clean headless lifecycle', () => {
    const actorsSrc = fs.readFileSync(
      path.resolve(__dirname, '../graphics/livingSeismicActors.ts'),
      'utf-8',
    );
    expect(actorsSrc).not.toContain('PointLight');
    // Strictly ZERO cartoon human operator geometry remains
    expect(actorsSrc).not.toContain('buildChiefSeismologist');
    expect(actorsSrc).not.toContain('hairCap');
    expect(actorsSrc).not.toContain('operatorHeadGroup');
    expect(actorsSrc).not.toContain('leftEyelid');
    // Authentic non-human telemetry hardware builders present
    expect(actorsSrc).toContain('buildBoreholeObservatoryTower');
    expect(actorsSrc).toContain('buildTelemetryMonolith');
    expect(actorsSrc).toContain('buildEmergencyBrakeSignalGantry');
    expect(actorsSrc).toContain('buildShinkansenBrakingArcs');
    expect(actorsSrc).toContain('buildInspectionDrone');

    const scene = new THREE.Scene();
    const registry = new DisposableRegistry();
    const concreteMat = registry.track(new THREE.MeshStandardMaterial({ color: '#94a3b8' }));
    const travertineMat = registry.track(new THREE.MeshStandardMaterial({ color: '#e2e8f0' }));
    const titaniumMat = registry.track(new THREE.MeshStandardMaterial({ color: '#cbd5e1' }));
    const bronzeMat = registry.track(new THREE.MeshStandardMaterial({ color: '#b45309' }));
    const leadCollarMat = registry.track(new THREE.MeshStandardMaterial({ color: '#10b981' }));

    const actors = new LivingSeismicActors(scene, registry, true, {
      concreteMat,
      travertineMat,
      titaniumMat,
      bronzeMat,
      leadCollarMat,
    });

    let pointLightCount = 0;
    scene.traverse((obj) => {
      if (obj instanceof THREE.PointLight) pointLightCount++;
    });
    expect(pointLightCount).toBe(0);
    expect(actors.rootGroup.children.length).toBeGreaterThanOrEqual(5);

    const director = new SeismicActivityDirector('eew_brake', false);
    const towerMeta = {
      stationBaseX: 8.4,
      towerFixedZ: 5.4,
      towerLrbZ: -4.2,
      plazaY: 1.14,
      activeStories: 10,
      storyStepH: 0.68,
      fixedRoofDisp: 0.4,
      lrbBearingDisp: 0.2,
      lrbSuperDisp: 0.08,
    };

    for (const phase of SEISMIC_ACTIVITY_PHASES) {
      director.setPhase(phase);
      actors.update(1.2, director.step(0.04), towerMeta);
    }

    actors.dispose();
    registry.disposeAll();
  });
});
