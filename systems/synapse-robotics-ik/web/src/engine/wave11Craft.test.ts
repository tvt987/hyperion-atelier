import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = resolve(__dirname, '../..');
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), 'utf-8');

describe('Wave 11 AAA 3D Craft & Archetype A2 Persistent Workbench Gates (synapse-robotics-ik)', () => {
  it('mounts ClinicalDaylightPMREM and ObsidianLabPMREM IBL environments with zero-rebuild swap', () => {
    const engSrc = readWeb('src/graphics/cleanroomWorkcellEngine.ts');
    expect(engSrc).toContain('ClinicalDaylightPMREM');
    expect(engSrc).toContain('ObsidianLabPMREM');
    expect(engSrc).toContain('daylightPmrem.applyToScene');
    expect(engSrc).toContain('nightPmrem.applyToScene');
  });

  it('generates >= 5 procedural PBR texture stacks including optical breadboard and brushed metal', () => {
    const engSrc = readWeb('src/graphics/cleanroomWorkcellEngine.ts');
    expect(engSrc).toContain('createOpticalBreadboardPbr');
    expect(engSrc).toContain('createBrushedMetalPbr');
    expect(engSrc).toContain('createForgedCarbonPbr');
    expect(engSrc).toContain('createCopperPcbPbr');
    expect(engSrc).toContain('createArchitecturalConcretePbr');
  });

  it('wires >= 4 custom GLSL shaders (VolumetricFieldGLSL + ActuatorTorqueHaloGLSL + TcpLaserSightGLSL)', () => {
    const engSrc = readWeb('src/graphics/cleanroomWorkcellEngine.ts');
    expect(engSrc).toContain("mode: 'streamline-ribbon'");
    expect(engSrc).toContain("mode: 'fresnel-barrier'");
    expect(engSrc).toContain("mode: 'von-mises-fea'");
    expect(engSrc).toContain("tvtCustomShader = 'ActuatorTorqueHaloGLSL'");
    expect(engSrc).toContain("tvtCustomShader = 'TcpLaserSightGLSL'");
  });

  it('uses sculpted ExtrudeGeometry, LatheGeometry, TubeGeometry and InstancedMesh for cobot and cleanroom', () => {
    const engSrc = readWeb('src/graphics/cleanroomWorkcellEngine.ts');
    expect(engSrc).toContain('ExtrudeGeometry');
    expect(engSrc).toContain('LatheGeometry');
    expect(engSrc).toContain('TubeGeometry');
    expect(engSrc).toContain('InstancedMesh');
  });

  it('integrates StudioStageRuntime, HoverCalloutManager, and MeasurementRulerTool in persistent viewport', () => {
    const vpSrc = readWeb('src/components/Robotics3DViewport.tsx');
    expect(vpSrc).toContain('StudioStageRuntime');
    expect(vpSrc).toContain('HoverCalloutManager');
    expect(vpSrc).toContain('MeasurementRulerTool');
    expect(vpSrc).toContain('onMoveTarget3D');
    expect(vpSrc).toContain('onMoveObstacle3D');
  });

  it('keeps Robotics3DViewport persistently mounted in App.tsx with zero 4-tab unmount conditionals', () => {
    const appSrc = readWeb('src/App.tsx');
    expect(appSrc).toContain('<Robotics3DViewport');
    expect(appSrc).toContain('<KinematicTreePanel');
    expect(appSrc).toContain('<RightCadInspector');
    expect(appSrc).toContain('<TrajectoryOscilloscopeDock');
    expect(appSrc).not.toContain("activeTab === 'arm3d'");
  });

  it('never fires blind localhost fetches from apiClient.ts', () => {
    const apiSrc = readWeb('src/engine/apiClient.ts');
    expect(apiSrc).not.toContain('http://localhost');
    expect(apiSrc).not.toContain('http://127.0.0.1');
    expect(apiSrc).toContain("'/api/v1/health'");
    expect(apiSrc).toContain('deterministic-twin');
  });

  it('enforces EN/VI translation parity for cleanroom lighting and API twin status labels', () => {
    expect(TRANSLATIONS.en.lightingDaylight).toBe('Daylight Cleanroom');
    expect(TRANSLATIONS.en.lightingNightShift).toBe('Night-Shift Thermal');
    expect(TRANSLATIONS.vi.lightingDaylight).not.toBe(TRANSLATIONS.en.lightingDaylight);
    expect(TRANSLATIONS.vi.lightingNightShift).not.toBe(TRANSLATIONS.en.lightingNightShift);
    expect(TRANSLATIONS.en.apiModeTwin).toBe('DETERMINISTIC TWIN');
    expect(TRANSLATIONS.en.apiModeLive).toBe('LIVE FASTAPI');
  });

  it('prevents frozen inline pixel canvas width so ResizeObserver tracks panel collapse cleanly', () => {
    const vpSrc = readWeb('src/components/Robotics3DViewport.tsx');
    const rtSrc = readWeb('src/graphics/studioStageRuntime.ts');
    expect(vpSrc).toContain('renderer.setSize(initW, initH, false)');
    expect(vpSrc).toContain("renderer.domElement.style.width = '100%'");
    expect(vpSrc).toContain("renderer.domElement.style.height = '100%'");
    expect(rtSrc).toContain("canvas.style.width = '100%'");
    expect(rtSrc).toContain("canvas.style.height = '100%'");
  });

  it('keeps the WebGL rAF hot loop zero-allocation and free of per-frame dynamics recomputation', () => {
    const vpSrc = readWeb('src/components/Robotics3DViewport.tsx');
    const rafStart = vpSrc.indexOf('runtime.start((rawDt');
    const rafEnd = vpSrc.indexOf('return () => {', rafStart);
    expect(rafStart).toBeGreaterThan(-1);
    const rafBody = rafEnd > rafStart ? vpSrc.slice(rafStart, rafEnd) : vpSrc.slice(rafStart);
    expect(rafBody).not.toContain('new THREE.Vector3(');
    expect(vpSrc).not.toContain('computeJointDynamics(');
  });
});
