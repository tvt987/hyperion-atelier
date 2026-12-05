import { describe, expect, it } from 'vitest';
import {
  CANYON_WATER_Y,
  buildAlpineCanyonTerrainGeometry,
  buildBlurredRotorDiscGeometry,
  buildMultiTierConiferGeometry,
  buildNavStrobeHaloGeometry,
  buildSculptedTiltrotorUavGeometry,
  evaluateAlpineTacticalAtmosphere,
  evaluateRayAabbSightline,
  sampleAlpineCanyonHeight,
  sampleCanyonRiverCenterX,
} from '../../graphics';

describe('Alpine Canyon Terrain, Atmosphere Diversity & Sculpted 3D Geometry', () => {
  it('enforces crisp Nordic/Alpine pre-dawn palette with zero pink-orange sunset monoculture', () => {
    const predawn = evaluateAlpineTacticalAtmosphere('predawn');
    expect(predawn.hours).toBeCloseTo(5.75, 2);
    expect(predawn.goldenFactor).toBe(0);
    // Cool glacial blue horizon (#7da8c4 -> B > R)
    const r = parseInt(predawn.horizonColorHex.slice(1, 3), 16);
    const b = parseInt(predawn.horizonColorHex.slice(5, 7), 16);
    expect(b).toBeGreaterThan(r);
  });

  it('provides three visually distinct lighting presets (predawn, noon, nvg-night)', () => {
    const d = evaluateAlpineTacticalAtmosphere('predawn');
    const n = evaluateAlpineTacticalAtmosphere('noon');
    const g = evaluateAlpineTacticalAtmosphere('nvg-night');
    expect(n.sunIntensity).toBeGreaterThan(d.sunIntensity);
    expect(g.nightFactor).toBe(1.0);
    expect(g.starVisibility).toBeGreaterThan(0.8);
    expect(new Set([d.horizonColorHex, n.horizonColorHex, g.horizonColorHex]).size).toBe(3);
  });

  it('carves a recessed glacial canyon river channel flanked by towering alpine ridges', () => {
    const cx = sampleCanyonRiverCenterX(0);
    const riverH = sampleAlpineCanyonHeight(cx, 0);
    const westWall = sampleAlpineCanyonHeight(cx - 85, 0);
    const eastWall = sampleAlpineCanyonHeight(cx + 85, 0);
    expect(riverH).toBeLessThan(CANYON_WATER_Y + 0.5);
    expect(westWall).toBeGreaterThan(22);
    expect(eastWall).toBeGreaterThan(22);
  });

  it('flattens stable concrete overlook shelf around SW Radar Outpost (-56, 48)', () => {
    const hCenter = sampleAlpineCanyonHeight(-56, 48);
    const hEdge = sampleAlpineCanyonHeight(-52, 48);
    expect(hCenter).toBeGreaterThan(10);
    expect(Math.abs(hCenter - hEdge)).toBeLessThan(1.5);
  });

  it('caps alpine terrain mesh strictly at 112x112 (25,088 triangles)', () => {
    const geo = buildAlpineCanyonTerrainGeometry(112);
    const idx = geo.getIndex();
    expect(idx).not.toBeNull();
    expect((idx?.count ?? 0) / 3).toBe(25088);
    geo.dispose();
  });

  it('builds valid merged sculpted tiltrotor UAV, rotor disc, strobe & multi-tier conifer geometries', () => {
    const uav = buildSculptedTiltrotorUavGeometry();
    const rotor = buildBlurredRotorDiscGeometry();
    const strobe = buildNavStrobeHaloGeometry();
    const tree = buildMultiTierConiferGeometry();

    expect(uav.getAttribute('position').count).toBeGreaterThan(200);
    expect(uav.getAttribute('normal').count).toBe(uav.getAttribute('position').count);
    expect(uav.getAttribute('uv').count).toBe(uav.getAttribute('position').count);
    expect(rotor.getAttribute('position').count).toBeGreaterThan(60);
    expect(strobe.getAttribute('position').count).toBeGreaterThan(40);
    expect(tree.getAttribute('position').count).toBeGreaterThan(150);

    uav.dispose();
    rotor.dispose();
    strobe.dispose();
    tree.dispose();
  });

  it('evaluates slab-method ray-vs-AABB canyon obstacle sightline clearance accurately', () => {
    const ridgeObstacle = {
      id: 'ridge-east',
      name: 'East Ridge Spur',
      min: [20, 0, -10] as const,
      max: [35, 30, 10] as const,
    };
    const blocked = evaluateRayAabbSightline([0, 15, 0], [50, 15, 0], [ridgeObstacle]);
    const clear = evaluateRayAabbSightline([0, 42, 0], [50, 42, 0], [ridgeObstacle]);
    expect(blocked.status).toBe('OBSTRUCTED');
    expect(blocked.blockingObstacleId).toBe('ridge-east');
    expect(clear.status).toBe('CLEAR');
    expect(clear.clearanceRatio).toBe(1.0);
  });
});
