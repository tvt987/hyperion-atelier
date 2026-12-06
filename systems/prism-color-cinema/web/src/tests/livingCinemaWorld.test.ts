import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  CINEMA_ACTIVITY_PHASES,
  CinemaActivityDirector,
  clampCinemaDt,
  getCinemaPhaseSpec,
  getNextCinemaPhase,
} from "../engines/cinemaActivityDirector";
import { buildLivingCinemaActors } from "../graphics/livingCinemaActors";
import { DisposableRegistry } from "../graphics/proceduralPbrFoundry";

const SRC_ROOT = resolve(__dirname, "..");

describe("Wave 18 Living World & Interactive Cinema Actors", () => {
  it("defines all 4 bilingual choreography phases and cyclic phase progression", () => {
    expect(CINEMA_ACTIVITY_PHASES).toHaveLength(4);
    expect(CINEMA_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      "log-ingest",
      "gamut-probe",
      "color-grade",
      "master-lock",
    ]);
    expect(CINEMA_ACTIVITY_PHASES[0].labelEn).toBe("01 Log Ingest");
    expect(CINEMA_ACTIVITY_PHASES[1].labelEn).toBe("02 Gamut Probe");
    expect(CINEMA_ACTIVITY_PHASES[2].labelEn).toBe("03 Color Grade");
    expect(CINEMA_ACTIVITY_PHASES[3].labelEn).toBe("04 Master Lock");
    for (const spec of CINEMA_ACTIVITY_PHASES) {
      expect(spec.labelVi.length).toBeGreaterThan(6);
      expect(spec.statusEn.length).toBeGreaterThan(10);
      expect(spec.statusVi.length).toBeGreaterThan(10);
      expect(spec.recommendedWipeX).toBeGreaterThan(0);
      expect(spec.recommendedWipeX).toBeLessThan(1);
    }
    expect(getNextCinemaPhase("log-ingest")).toBe("gamut-probe");
    expect(getNextCinemaPhase("gamut-probe")).toBe("color-grade");
    expect(getNextCinemaPhase("color-grade")).toBe("master-lock");
    expect(getNextCinemaPhase("master-lock")).toBe("log-ingest");
    expect(getCinemaPhaseSpec("color-grade").code).toBe("03");
  });

  it("clamps dt safely for negative, NaN, Infinity, and large frame spikes", () => {
    expect(clampCinemaDt(-0.25)).toBe(0);
    expect(clampCinemaDt(0)).toBe(0);
    expect(clampCinemaDt(Number.NaN)).toBe(0);
    expect(clampCinemaDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampCinemaDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampCinemaDt(0.45)).toBe(0.05);
  });

  it("auto-cycles cleanly through all 4 phases and stops auto-cycle on manual phase selection", () => {
    const director = new CinemaActivityDirector("log-ingest", true);
    const seen = new Set<string>([director.phase]);

    // Step 40s in 0.05s increments (800 ticks) -> must visit all 4 phases
    for (let i = 0; i < 800; i++) {
      director.step(0.05, true, 1.0);
      seen.add(director.phase);
    }
    expect(seen.size).toBe(4);

    // Manual selection with disableAutoCycle=true locks phase cleanly
    director.setPhase("color-grade", true);
    expect(director.phase).toBe("color-grade");
    expect(director.autoCycle).toBe(false);
    for (let i = 0; i < 300; i++) {
      const changed = director.step(0.05, true, 1.0);
      expect(changed).toBe(false);
    }
    expect(director.phase).toBe("color-grade");

    // Paused playback does not advance auto-cycle
    director.setAutoCycle(true);
    for (let i = 0; i < 300; i++) {
      const changed = director.step(0.05, false, 1.0);
      expect(changed).toBe(false);
    }
    expect(director.phase).toBe("color-grade");
  });

  it("drives open 3/4 colorist face gaze, natural blinking, active trackball spin in Phase 3, and Approval Slate + Dolby Seal in Phase 4", () => {
    const director = new CinemaActivityDirector("color-grade", false);
    let maxBlink = 0;
    let maxTotalYaw = 0;

    for (let i = 0; i < 120; i++) {
      director.step(0.05, true, 1.0);
      const snap = director.getSnapshot();
      maxBlink = Math.max(maxBlink, snap.colorist.blinkFactor);
      maxTotalYaw = Math.max(
        maxTotalYaw,
        Math.abs(snap.colorist.torsoYaw + snap.colorist.headYaw),
      );
    }

    const gradeSnap = director.getSnapshot();
    expect(maxBlink).toBeGreaterThan(0.5);
    expect(maxTotalYaw).toBeLessThan(0.85);
    expect(gradeSnap.colorist.trackballSpinRate[1]).toBeGreaterThan(2.0);
    expect(gradeSnap.colorist.trackballSpinRate[2]).toBeGreaterThan(2.0);
    expect(gradeSnap.colorist.slateVisibleWeight).toBeLessThan(0.1);
    expect(gradeSnap.projector.beamRgb[0]).toBeGreaterThan(gradeSnap.projector.beamRgb[2]);

    // Switch to Phase 4: Master Lock -> Approval Slate rises clear of face + Dolby Seal illuminates
    director.setPhase("master-lock", true);
    for (let i = 0; i < 60; i++) {
      director.step(0.05, true, 1.0);
    }
    const lockSnap = director.getSnapshot();
    expect(lockSnap.colorist.slateVisibleWeight).toBeGreaterThan(0.85);
    expect(lockSnap.colorist.rightHandTarget[0]).toBeGreaterThan(0.95);
    expect(lockSnap.colorist.rightHandTarget[1]).toBeGreaterThan(1.32);
    expect(lockSnap.seal.activeWeight).toBeGreaterThan(0.88);
    expect(lockSnap.seal.elevationOffset).toBeGreaterThan(0.08);
  });

  it("sweeps the 3D Calibration Probe Drone safely across the 4K HDR screen in Phase 2 with cyan/gold rings", () => {
    const director = new CinemaActivityDirector("gamut-probe", false);
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;

    for (let i = 0; i < 140; i++) {
      director.step(0.05, true, 1.0);
      const p = director.getSnapshot().probe;
      minX = Math.min(minX, p.pos[0]);
      maxX = Math.max(maxX, p.pos[0]);
      minZ = Math.min(minZ, p.pos[2]);
    }

    const probeSnap = director.getSnapshot().probe;
    expect(maxX - minX).toBeGreaterThan(1.8);
    // Curved cinema wall sits around z = -1.78 .. -1.42; probe stays safely in front (z > -1.05)
    expect(minZ).toBeGreaterThan(-1.05);
    expect(probeSnap.scanRingStrength).toBeGreaterThan(0.88);
    expect(director.getSnapshot().projector.beamRgb[2]).toBeGreaterThan(
      director.getSnapshot().projector.beamRgb[0],
    );
  });

  it("builds all 3D Living Cinema Actors with 0 PointLights and disposes 100% of tracked GPU resources", () => {
    const scene = new THREE.Scene();
    const consoleGroup = new THREE.Group();
    const roomGroup = new THREE.Group();
    scene.add(consoleGroup, roomGroup);

    const registry = new DisposableRegistry();
    const matA = registry.track(new THREE.MeshStandardMaterial({ color: "#222" }));
    const matB = registry.track(new THREE.MeshStandardMaterial({ color: "#b88" }));
    const matC = registry.track(new THREE.MeshStandardMaterial({ color: "#543" }));

    const actors = buildLivingCinemaActors({
      scene,
      consoleGroup,
      roomGroup,
      obsidianMetalMat: matA,
      bronzeMetalMat: matB,
      woodSlatMat: matC,
      registry,
    });

    expect(actors.coloristRoot.name).toBe("di-master-colorist");
    expect(actors.probeDroneGroup.name).toBe("cie-gamut-probe-drone");
    expect(actors.masterSealGroup.name).toBe("dolby-aces-master-seal");
    expect(registry.count).toBeGreaterThan(35);

    let pointLightCount = 0;
    scene.traverse((obj) => {
      if (obj instanceof THREE.PointLight) pointLightCount += 1;
    });
    expect(pointLightCount).toBe(0);

    registry.disposeAll();
    expect(registry.count).toBe(0);
    expect(registry.textureCount).toBe(0);
  });

  it("enforces zero PointLights, zero emojis, zero backdrop-filter, and zero SAST anti-patterns in Living World sources", () => {
    const filesToCheck = [
      join(SRC_ROOT, "engines", "cinemaActivityDirector.ts"),
      join(SRC_ROOT, "graphics", "livingCinemaActors.ts"),
      join(SRC_ROOT, "graphics", "buildDiTheaterScene.ts"),
      join(SRC_ROOT, "components", "DiTheaterViewport.tsx"),
      join(SRC_ROOT, "App.tsx"),
      join(SRC_ROOT, "i18n", "translations.ts"),
      join(SRC_ROOT, "styles.css"),
    ];
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const filePath of filesToCheck) {
      const src = readFileSync(filePath, "utf-8");
      expect(src, `PointLight constructor found in ${filePath}`).not.toContain(
        "new THREE.PointLight",
      );
      expect(emojiRe.test(src), `Unicode emoji/dingbat found in ${filePath}`).toBe(false);
      expect(src, `dangerouslySetInnerHTML found in ${filePath}`).not.toContain(
        "dangerouslySetInnerHTML",
      );
      expect(src, `innerHTML found in ${filePath}`).not.toContain("innerHTML");
      expect(src, `eval() found in ${filePath}`).not.toMatch(/\beval\s*\(/);
      expect(src, `new Function found in ${filePath}`).not.toContain("new Function");
    }

    const css = readFileSync(join(SRC_ROOT, "styles.css"), "utf-8");
    expect(css).not.toContain("backdrop-filter");
    expect(css).not.toContain("backdrop-blur");
  });
});
