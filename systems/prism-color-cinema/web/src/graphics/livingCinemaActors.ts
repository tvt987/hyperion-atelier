import * as THREE from "three";
import { CinemaKinematicsFrame } from "../engines/cinemaActivityDirector";
import { DisposableRegistry } from "./proceduralPbrFoundry";

export interface LivingCinemaActorsHandles {
  readonly coloristRoot: THREE.Group;
  readonly probeDroneGroup: THREE.Group;
  readonly masterSealGroup: THREE.Group;
  readonly beamEnhancementGroup: THREE.Group;
  setProjectorBeamVisible(visible: boolean): void;
  update(
    kinematics: CinemaKinematicsFrame,
    dt: number,
    elapsedSec: number,
    trackballMeshes: readonly [THREE.Mesh, THREE.Mesh, THREE.Mesh],
    trackballRingMats: readonly [THREE.ShaderMaterial, THREE.ShaderMaterial, THREE.ShaderMaterial],
    projectorBeamMesh: THREE.Mesh,
    projectorBeamMaterial: THREE.ShaderMaterial,
  ): void;
}

function createCanvasTextureSafe(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  registry: DisposableRegistry,
): THREE.Texture {
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      draw(ctx, width, height);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return registry.track(tex);
    }
  }
  const fallbackData = new Uint8Array([245, 180, 48, 255]);
  const fallback = new THREE.DataTexture(fallbackData, 1, 1, THREE.RGBAFormat);
  fallback.colorSpace = THREE.SRGBColorSpace;
  fallback.needsUpdate = true;
  return registry.track(fallback);
}

function createApprovalSlateTexture(registry: DisposableRegistry): THREE.Texture {
  return createCanvasTextureSafe(
    256,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = "#121419";
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, w - 12, h - 12);

      // Subtle technical grid divider lines
      ctx.strokeStyle = "#2d3340";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 54);
      ctx.lineTo(w - 14, 54);
      ctx.moveTo(14, 118);
      ctx.lineTo(w - 14, 118);
      ctx.moveTo(w * 0.5, 54);
      ctx.lineTo(w * 0.5, 118);
      ctx.stroke();

      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 20px monospace";
      ctx.fillText("PRISM DI · ACES 2.0", 18, 38);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 12px monospace";
      ctx.fillText("GAMUT", 18, 74);
      ctx.fillText("PEAK ODT", w * 0.5 + 10, 74);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 18px monospace";
      ctx.fillText("DCI-P3", 18, 102);
      ctx.fillText("1000 NIT", w * 0.5 + 10, 102);

      // Green-gold master locked badge bar
      ctx.fillStyle = "rgba(52, 211, 153, 0.22)";
      ctx.fillRect(18, 132, w - 36, 40);
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 132, w - 36, 40);

      ctx.fillStyle = "#34d399";
      ctx.font = "bold 19px monospace";
      ctx.fillText("MASTER APPROVED", 36, 159);
    },
    registry,
  );
}

function createClapperStripeTexture(registry: DisposableRegistry): THREE.Texture {
  return createCanvasTextureSafe(
    256,
    48,
    (ctx, w, h) => {
      ctx.fillStyle = "#111318";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#f1f5f9";
      for (let x = -32; x < w + 32; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + 22, h);
        ctx.lineTo(x + 40, 0);
        ctx.lineTo(x + 18, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(0, h - 5, w, 5);
    },
    registry,
  );
}

function createMasterSealTexture(registry: DisposableRegistry): THREE.Texture {
  return createCanvasTextureSafe(
    256,
    256,
    (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.clearRect(0, 0, w, h);

      const grad = ctx.createRadialGradient(cx, cy, 14, cx, cy, 118);
      grad.addColorStop(0, "#3b2609");
      grad.addColorStop(0.68, "#1c150c");
      grad.addColorStop(1, "#0d0c0e");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 118, 0, Math.PI * 2);
      ctx.fill();

      // Concentric gold certification rings
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, 114, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 98, 0, Math.PI * 2);
      ctx.stroke();

      // Prism emblem triangle
      ctx.strokeStyle = "#fde68a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, 54);
      ctx.lineTo(cx + 30, 102);
      ctx.lineTo(cx - 30, 102);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(cx, 84, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = "center";
      ctx.fillStyle = "#fde68a";
      ctx.font = "bold 20px monospace";
      ctx.fillText("DOLBY VISION", cx, 134);

      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 17px monospace";
      ctx.fillText("ACES 2.0", cx, 158);

      ctx.fillStyle = "#34d399";
      ctx.font = "bold 16px monospace";
      ctx.fillText("MASTER LOCK", cx, 184);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "bold 12px monospace";
      ctx.fillText("DCI-P3 · 1000 NIT", cx, 206);
    },
    registry,
  );
}

function createDeskScopeBarTexture(registry: DisposableRegistry): THREE.Texture {
  return createCanvasTextureSafe(
    256,
    96,
    (ctx, w, h) => {
      ctx.fillStyle = "#0b0d11";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#222936";
      ctx.lineWidth = 1;
      for (let y = 16; y < h; y += 16) {
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.lineTo(w - 8, y);
        ctx.stroke();
      }
      const colors = ["#f87171", "#34d399", "#38bdf8"];
      for (let ch = 0; ch < 3; ch++) {
        ctx.strokeStyle = colors[ch];
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        const x0 = 14 + ch * 78;
        for (let i = 0; i <= 18; i++) {
          const px = x0 + (i / 18) * 68;
          const py =
            52 +
            Math.sin(i * 0.65 + ch * 1.4) * 18 +
            Math.cos(i * 1.3 - ch) * 8;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 10px monospace";
      ctx.fillText("ACEScg PARADE · 1000 NIT", 12, 14);
    },
    registry,
  );
}

interface ArmRig {
  readonly shoulderOffset: THREE.Vector3;
  readonly upperArmGroup: THREE.Group;
  readonly forearmGroup: THREE.Group;
  readonly handGroup: THREE.Group;
  readonly upperLen: number;
  readonly lowerLen: number;
  readonly poleDir: THREE.Vector3;
}

export function buildLivingCinemaActors(params: {
  scene: THREE.Scene;
  consoleGroup: THREE.Group;
  roomGroup: THREE.Group;
  obsidianMetalMat: THREE.MeshStandardMaterial;
  bronzeMetalMat: THREE.MeshStandardMaterial;
  woodSlatMat: THREE.MeshStandardMaterial;
  registry: DisposableRegistry;
}): LivingCinemaActorsHandles {
  const {
    scene,
    consoleGroup,
    roomGroup,
    obsidianMetalMat,
    bronzeMetalMat,
    woodSlatMat,
    registry,
  } = params;

  // =========================================================================
  // 1. SCULPTED 3D SENIOR HOLLYWOOD DI MASTER COLORIST + SWIVEL STUDIO CHAIR
  //    Mounted inside consoleGroup at local (x=0.42, y=0, z=-0.56)
  //    Facing +Z in 3/4 view toward trackballs, scopes & camera — NEVER occluded!
  // =========================================================================
  const coloristRoot = new THREE.Group();
  coloristRoot.name = "di-master-colorist";
  coloristRoot.position.set(0.42, 0, -0.56);
  consoleGroup.add(coloristRoot);

  // Materials (pure Hemisphere + Directional + emissive bounce fills)
  const skinMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#e9bc9a",
      emissive: new THREE.Color("#3b1f12"),
      emissiveIntensity: 0.18,
      roughness: 0.56,
      metalness: 0.02,
    }),
  );
  const cheekBlushMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#df8b7b",
      emissive: new THREE.Color("#3b1510"),
      emissiveIntensity: 0.12,
      roughness: 0.65,
      metalness: 0.0,
    }),
  );
  const lipMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#c66c62",
      emissive: new THREE.Color("#451814"),
      emissiveIntensity: 0.22,
      roughness: 0.45,
      metalness: 0.02,
    }),
  );
  const teethMat = registry.track(
    new THREE.MeshBasicMaterial({ color: "#f6f3eb" }),
  );
  const scleraMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#fafcff",
      emissive: new THREE.Color("#d9e6f6"),
      emissiveIntensity: 0.34,
      roughness: 0.22,
      metalness: 0.0,
    }),
  );
  const irisMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#573620",
      emissive: new THREE.Color("#2b170b"),
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.06,
    }),
  );
  const pupilMat = registry.track(
    new THREE.MeshBasicMaterial({ color: "#0b0d12" }),
  );
  const catchlightMat = registry.track(
    new THREE.MeshBasicMaterial({ color: "#ffffff" }),
  );
  const hairMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#2b221e",
      roughness: 0.66,
      metalness: 0.08,
    }),
  );
  const silverStreakMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#b7beca",
      roughness: 0.52,
      metalness: 0.14,
    }),
  );
  const browMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#2c211b",
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const tortoiseFrameMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#8a4b1f",
      emissive: new THREE.Color("#3a1b06"),
      emissiveIntensity: 0.25,
      roughness: 0.24,
      metalness: 0.22,
    }),
  );
  const glassLensMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#88d4fb",
      emissive: new THREE.Color("#2b6a96"),
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.14,
      roughness: 0.1,
      metalness: 0.1,
      depthWrite: false,
    }),
  );
  const cardiganMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#333944",
      emissive: new THREE.Color("#11151d"),
      emissiveIntensity: 0.16,
      roughness: 0.84,
      metalness: 0.05,
    }),
  );
  const cardiganTrimMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#232831",
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const creamCollarMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#f2eadb",
      emissive: new THREE.Color("#3b3224"),
      emissiveIntensity: 0.16,
      roughness: 0.68,
      metalness: 0.02,
    }),
  );
  const trousersMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#20242c",
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  const leatherChairMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#23252b",
      roughness: 0.56,
      metalness: 0.12,
    }),
  );

  // 1A. Grounded Sculpted Walnut & Leather DI Executive Studio Swivel Chair
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0, 0, -0.1);
  coloristRoot.add(chairGroup);

  const hubGeo = registry.track(new THREE.CylinderGeometry(0.06, 0.075, 0.08, 16));
  const hubMesh = new THREE.Mesh(hubGeo, obsidianMetalMat);
  hubMesh.position.set(0, 0.07, 0);
  chairGroup.add(hubMesh);

  const legBarGeo = registry.track(new THREE.BoxGeometry(0.045, 0.035, 0.34));
  const casterGeo = registry.track(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 12));
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.3;
    const arm = new THREE.Mesh(legBarGeo, obsidianMetalMat);
    arm.position.set(Math.sin(ang) * 0.16, 0.06, Math.cos(ang) * 0.16);
    arm.rotation.y = ang;
    const caster = new THREE.Mesh(casterGeo, obsidianMetalMat);
    caster.rotation.z = Math.PI / 2;
    caster.position.set(Math.sin(ang) * 0.31, 0.028, Math.cos(ang) * 0.31);
    chairGroup.add(arm, caster);
  }

  const pistonGeo = registry.track(new THREE.CylinderGeometry(0.032, 0.038, 0.38, 14));
  const piston = new THREE.Mesh(pistonGeo, bronzeMetalMat);
  piston.position.set(0, 0.28, 0);
  chairGroup.add(piston);

  const seatShellGeo = registry.track(new THREE.BoxGeometry(0.54, 0.045, 0.48));
  const seatShell = new THREE.Mesh(seatShellGeo, woodSlatMat);
  seatShell.position.set(0, 0.48, 0.04);
  const seatPadGeo = registry.track(new THREE.BoxGeometry(0.5, 0.075, 0.45));
  const seatPad = new THREE.Mesh(seatPadGeo, leatherChairMat);
  seatPad.position.set(0, 0.53, 0.05);
  seatPad.castShadow = true;
  chairGroup.add(seatShell, seatPad);

  const backSpineGeo = registry.track(new THREE.BoxGeometry(0.09, 0.52, 0.045));
  const backSpine = new THREE.Mesh(backSpineGeo, bronzeMetalMat);
  backSpine.position.set(0, 0.74, -0.21);
  backSpine.rotation.x = -0.1;
  const backWoodGeo = registry.track(new THREE.BoxGeometry(0.48, 0.44, 0.04));
  const backWood = new THREE.Mesh(backWoodGeo, woodSlatMat);
  backWood.position.set(0, 0.86, -0.22);
  backWood.rotation.x = -0.08;
  const backPadGeo = registry.track(new THREE.BoxGeometry(0.44, 0.4, 0.06));
  const backPad = new THREE.Mesh(backPadGeo, leatherChairMat);
  backPad.position.set(0, 0.86, -0.18);
  backPad.rotation.x = -0.08;
  chairGroup.add(backSpine, backWood, backPad);

  // 1B. Seated Lower Body (Hips + Thighs + Calves grounded neatly under console)
  const pelvisGeo = registry.track(new THREE.BoxGeometry(0.4, 0.14, 0.26));
  const pelvis = new THREE.Mesh(pelvisGeo, trousersMat);
  pelvis.position.set(0, 0.61, -0.02);
  coloristRoot.add(pelvis);

  const thighGeo = registry.track(new THREE.CylinderGeometry(0.082, 0.072, 0.42, 12));
  const calfGeo = registry.track(new THREE.CylinderGeometry(0.066, 0.052, 0.46, 12));
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(thighGeo, trousersMat);
    thigh.rotation.x = Math.PI / 2 - 0.08;
    thigh.position.set(side * 0.115, 0.59, 0.18);
    const calf = new THREE.Mesh(calfGeo, trousersMat);
    calf.position.set(side * 0.115, 0.34, 0.37);
    coloristRoot.add(thigh, calf);
  }

  // 1C. Upper Body — Tailored Charcoal Studio Cardigan over Warm Cream Collar
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.66, -0.02);
  coloristRoot.add(torsoPivot);

  const torsoGeo = registry.track(new THREE.CylinderGeometry(0.215, 0.185, 0.5, 18));
  const torsoMesh = new THREE.Mesh(torsoGeo, cardiganMat);
  torsoMesh.scale.set(1.16, 1.0, 0.66);
  torsoMesh.position.set(0, 0.26, 0);
  torsoMesh.castShadow = true;
  torsoPivot.add(torsoMesh);

  // Shoulder yoke & softly sculpted cardigan shoulders
  const yokeGeo = registry.track(new THREE.SphereGeometry(0.115, 16, 12));
  const shoulderL = new THREE.Mesh(yokeGeo, cardiganMat);
  shoulderL.position.set(-0.225, 0.45, 0.0);
  shoulderL.scale.set(1.05, 0.92, 0.92);
  const shoulderR = new THREE.Mesh(yokeGeo, cardiganMat);
  shoulderR.position.set(0.225, 0.45, 0.0);
  shoulderR.scale.set(1.05, 0.92, 0.92);
  torsoPivot.add(shoulderL, shoulderR);

  // Warm Cream Dress Shirt V-Insert + Crisp Folded Collar
  const shirtInsertGeo = registry.track(new THREE.CylinderGeometry(0.082, 0.024, 0.22, 12));
  const shirtInsert = new THREE.Mesh(shirtInsertGeo, creamCollarMat);
  shirtInsert.scale.set(1.25, 1.0, 0.45);
  shirtInsert.position.set(0, 0.41, 0.125);
  torsoPivot.add(shirtInsert);

  const collarLeafGeo = registry.track(new THREE.BoxGeometry(0.088, 0.052, 0.024));
  const collarL = new THREE.Mesh(collarLeafGeo, creamCollarMat);
  collarL.position.set(-0.056, 0.505, 0.092);
  collarL.rotation.set(0.18, 0.44, -0.26);
  const collarR = new THREE.Mesh(collarLeafGeo, creamCollarMat);
  collarR.position.set(0.056, 0.505, 0.092);
  collarR.rotation.set(0.18, -0.44, 0.26);
  const collarBackGeo = registry.track(
    new THREE.TorusGeometry(0.082, 0.02, 8, 18, Math.PI * 1.15),
  );
  const collarBack = new THREE.Mesh(collarBackGeo, creamCollarMat);
  collarBack.rotation.x = Math.PI / 2;
  collarBack.rotation.z = -Math.PI * 0.08;
  collarBack.position.set(0, 0.515, -0.005);
  torsoPivot.add(collarL, collarR, collarBack);

  // Cardigan V-neck ribbed placket strips + machined bronze buttons + DI lapel badge
  const placketGeo = registry.track(new THREE.BoxGeometry(0.032, 0.24, 0.022));
  const placketL = new THREE.Mesh(placketGeo, cardiganTrimMat);
  placketL.position.set(-0.056, 0.41, 0.138);
  placketL.rotation.z = 0.28;
  const placketR = new THREE.Mesh(placketGeo, cardiganTrimMat);
  placketR.position.set(0.056, 0.41, 0.138);
  placketR.rotation.z = -0.28;
  const centerPlacketGeo = registry.track(new THREE.BoxGeometry(0.034, 0.26, 0.02));
  const centerPlacket = new THREE.Mesh(centerPlacketGeo, cardiganTrimMat);
  centerPlacket.position.set(0, 0.17, 0.135);
  torsoPivot.add(placketL, placketR, centerPlacket);

  const buttonGeo = registry.track(new THREE.CylinderGeometry(0.011, 0.011, 0.009, 10));
  for (let b = 0; b < 3; b++) {
    const btn = new THREE.Mesh(buttonGeo, bronzeMetalMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, 0.25 - b * 0.075, 0.146);
    torsoPivot.add(btn);
  }

  const badgeGeo = registry.track(new THREE.BoxGeometry(0.048, 0.024, 0.01));
  const badge = new THREE.Mesh(badgeGeo, bronzeMetalMat);
  badge.position.set(-0.125, 0.36, 0.132);
  badge.rotation.y = -0.22;
  torsoPivot.add(badge);

  // 1D. Neck & Sculpted Expressive Head (100% OPEN BRIGHT FACE + BACK-TILTED HAIR!)
  const neckGeo = registry.track(new THREE.CylinderGeometry(0.058, 0.068, 0.11, 14));
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 0.545, 0.008);
  torsoPivot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.61, 0.012);
  torsoPivot.add(headPivot);

  const headCoreGeo = registry.track(new THREE.SphereGeometry(0.155, 24, 18));
  const headMesh = new THREE.Mesh(headCoreGeo, skinMat);
  headMesh.position.set(0, 0.125, 0);
  headMesh.scale.set(0.95, 1.06, 0.96);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Face container anchored at head center (0, 0.125, 0)
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 0.125, 0);
  headPivot.add(faceGroup);

  // Ears (left & right)
  const earGeo = registry.track(new THREE.SphereGeometry(0.032, 10, 8));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.45, 1.05, 0.72);
    ear.position.set(side * 0.146, -0.004, -0.012);
    faceGroup.add(ear);
  }

  // Sculpted rounded nose bridge & tip (+Z)
  const noseGeo = registry.track(new THREE.SphereGeometry(0.022, 12, 10));
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.scale.set(0.75, 1.12, 1.05);
  nose.position.set(0, -0.008, 0.146);
  faceGroup.add(nose);

  // Subtle warm cheekbone glow
  const blushGeo = registry.track(new THREE.SphereGeometry(0.026, 10, 8));
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(blushGeo, cheekBlushMat);
    blush.scale.set(1.1, 0.68, 0.35);
    blush.position.set(side * 0.072, -0.024, 0.125);
    faceGroup.add(blush);
  }

  // Distinct 3D Eyes: White Sclera + Deep Hazel Iris + Jet Pupil + Bright White Catchlight + Eyelids!
  const scleraGeo = registry.track(new THREE.SphereGeometry(0.025, 14, 12));
  const irisGeo = registry.track(new THREE.SphereGeometry(0.0148, 12, 10));
  const pupilGeo = registry.track(new THREE.SphereGeometry(0.0086, 10, 8));
  const catchGeo = registry.track(new THREE.SphereGeometry(0.0046, 8, 8));
  const lidGeo = registry.track(
    new THREE.SphereGeometry(0.027, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
  );
  const eyelidMeshes: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.052, 0.022, 0.128);
    faceGroup.add(eyeGroup);

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.02, 0.92, 0.62);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.scale.set(1.0, 1.0, 0.55);
    iris.position.set(0, 0, 0.0115);
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(1.0, 1.0, 0.5);
    pupil.position.set(0, 0, 0.016);
    eyeGroup.add(pupil);

    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(0.0052, 0.0058, 0.0195);
    eyeGroup.add(catchlight);

    // Animated upper eyelid cap (rotated up-open at rest, closes smoothly on blink)
    const lid = new THREE.Mesh(lidGeo, skinMat);
    lid.scale.set(1.06, 0.98, 0.72);
    lid.rotation.x = -1.15;
    eyeGroup.add(lid);
    eyelidMeshes.push(lid);
  }

  // Expressive Arched Eyebrows
  const browGeo = registry.track(
    new THREE.TorusGeometry(0.036, 0.0056, 8, 14, Math.PI * 0.46),
  );
  const browMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(side * 0.052, 0.042, 0.132);
    brow.rotation.z = Math.PI * 0.27 - side * 0.05;
    faceGroup.add(brow);
    browMeshes.push(brow);
  }

  // Warm Expressive Upward-Curved Smiling Mouth (+ subtle bright ivory smile highlight)
  const smileGroup = new THREE.Group();
  smileGroup.position.set(0, -0.044, 0.132);
  faceGroup.add(smileGroup);

  const smileArcGeo = registry.track(
    new THREE.TorusGeometry(0.034, 0.0068, 8, 18, Math.PI * 0.68),
  );
  const smileLip = new THREE.Mesh(smileArcGeo, lipMat);
  // Arc centered at bottom (270 deg) -> authentic upward smile!
  smileLip.rotation.z = Math.PI + Math.PI * 0.16;
  smileGroup.add(smileLip);

  const smileTeethGeo = registry.track(
    new THREE.TorusGeometry(0.028, 0.0036, 6, 14, Math.PI * 0.52),
  );
  const smileTeeth = new THREE.Mesh(smileTeethGeo, teethMat);
  smileTeeth.rotation.z = Math.PI + Math.PI * 0.24;
  smileTeeth.position.set(0, 0.002, -0.002);
  smileGroup.add(smileTeeth);

  // Tortoiseshell Cinema Glasses (clear optical frames, thin bridge, temple arms, low-opacity AR lens)
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.022, 0.153);
  faceGroup.add(glassesGroup);

  const rimGeo = registry.track(new THREE.TorusGeometry(0.035, 0.0052, 10, 24));
  const lensDiscGeo = registry.track(new THREE.CircleGeometry(0.032, 20));
  const templeArmGeo = registry.track(new THREE.BoxGeometry(0.005, 0.008, 0.175));
  const hingePinGeo = registry.track(new THREE.BoxGeometry(0.011, 0.007, 0.008));

  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(rimGeo, tortoiseFrameMat);
    rim.scale.set(1.12, 0.9, 1.0);
    rim.position.set(side * 0.053, 0, 0);
    glassesGroup.add(rim);

    const lens = new THREE.Mesh(lensDiscGeo, glassLensMat);
    lens.scale.set(1.08, 0.86, 1.0);
    lens.position.set(side * 0.053, 0, -0.002);
    glassesGroup.add(lens);

    const hinge = new THREE.Mesh(hingePinGeo, bronzeMetalMat);
    hinge.position.set(side * 0.095, 0.006, -0.004);
    glassesGroup.add(hinge);

    const temple = new THREE.Mesh(templeArmGeo, tortoiseFrameMat);
    temple.position.set(side * 0.122, 0.005, -0.088);
    temple.rotation.y = side * -0.26;
    glassesGroup.add(temple);
  }

  const bridgeGeo = registry.track(
    new THREE.TorusGeometry(0.014, 0.0042, 8, 12, Math.PI),
  );
  const bridge = new THREE.Mesh(bridgeGeo, tortoiseFrameMat);
  bridge.position.set(0, 0.003, 0.001);
  glassesGroup.add(bridge);

  // Hair Strictly Back-Tilted (thetaLength <= 0.48 * PI, rotation.x = -0.64, z = -0.052)
  // Full Hollywood director swept-back silhouette, strictly above hairline and NEVER covering face (+Z)
  const crownHairGeo = registry.track(
    new THREE.SphereGeometry(0.168, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.48),
  );
  const crownHair = new THREE.Mesh(crownHairGeo, hairMat);
  crownHair.position.set(0, 0.044, -0.048);
  crownHair.rotation.x = -0.62;
  crownHair.scale.set(1.02, 1.08, 1.04);
  faceGroup.add(crownHair);

  // Swept-back upper coiffure crest strictly above forehead (y = +0.165, z = +0.01) for sculptural hair volume
  const hairCrestGeo = registry.track(new THREE.SphereGeometry(0.115, 16, 12));
  const hairCrest = new THREE.Mesh(hairCrestGeo, hairMat);
  hairCrest.scale.set(1.18, 0.56, 0.92);
  hairCrest.position.set(-0.014, 0.162, -0.012);
  hairCrest.rotation.set(-0.28, 0.06, -0.1);
  faceGroup.add(hairCrest);

  const hairPartWave = new THREE.Mesh(hairCrestGeo, silverStreakMat);
  hairPartWave.scale.set(0.68, 0.34, 0.72);
  hairPartWave.position.set(0.064, 0.15, -0.018);
  hairPartWave.rotation.set(-0.24, -0.18, 0.22);
  faceGroup.add(hairPartWave);

  const rearHairGeo = registry.track(new THREE.SphereGeometry(0.146, 16, 12));
  const rearHair = new THREE.Mesh(rearHairGeo, hairMat);
  rearHair.position.set(0, -0.004, -0.074);
  rearHair.scale.set(0.98, 1.0, 0.76);
  faceGroup.add(rearHair);

  // Distinguished Hollywood Colorist silver temple locks swept strictly behind z <= -0.02
  const sideWaveGeo = registry.track(new THREE.SphereGeometry(0.06, 12, 10));
  for (const side of [-1, 1]) {
    const wave = new THREE.Mesh(sideWaveGeo, hairMat);
    wave.scale.set(0.62, 1.24, 1.3);
    wave.position.set(side * 0.136, 0.052, -0.042);
    const streak = new THREE.Mesh(sideWaveGeo, silverStreakMat);
    streak.scale.set(0.36, 0.62, 1.0);
    streak.position.set(side * 0.144, 0.038, -0.028);
    faceGroup.add(wave, streak);
  }

  // 1E. Articulated 2-Bone IK Arms + Sculpted Hands + Hinged ACES 2.0 Approval Slate
  const upperLen = 0.37;
  const lowerLen = 0.35;
  const upperGeo = registry.track(new THREE.CylinderGeometry(0.056, 0.048, upperLen, 12));
  upperGeo.translate(0, upperLen * 0.5, 0);
  const elbowGeo = registry.track(new THREE.SphereGeometry(0.048, 12, 10));
  const lowerGeo = registry.track(new THREE.CylinderGeometry(0.046, 0.038, lowerLen, 12));
  lowerGeo.translate(0, lowerLen * 0.5, 0);
  const cuffGeo = registry.track(new THREE.CylinderGeometry(0.042, 0.041, 0.028, 12));
  const palmGeo = registry.track(new THREE.BoxGeometry(0.076, 0.032, 0.082));
  const fingerGeo = registry.track(new THREE.BoxGeometry(0.015, 0.022, 0.048));
  const thumbGeo = registry.track(new THREE.BoxGeometry(0.018, 0.022, 0.04));

  const createArm = (side: -1 | 1): ArmRig => {
    const upperArmGroup = new THREE.Group();
    const upperMesh = new THREE.Mesh(upperGeo, cardiganMat);
    upperMesh.castShadow = true;
    upperArmGroup.add(upperMesh);

    const elbowCap = new THREE.Mesh(elbowGeo, cardiganMat);
    elbowCap.position.set(0, upperLen, 0);
    upperArmGroup.add(elbowCap);
    consoleGroup.add(upperArmGroup);

    const forearmGroup = new THREE.Group();
    const lowerMesh = new THREE.Mesh(lowerGeo, cardiganMat);
    lowerMesh.castShadow = true;
    forearmGroup.add(lowerMesh);

    const cuff = new THREE.Mesh(cuffGeo, creamCollarMat);
    cuff.position.set(0, lowerLen - 0.016, 0);
    forearmGroup.add(cuff);
    consoleGroup.add(forearmGroup);

    const handGroup = new THREE.Group();
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, 0, 0.025);
    handGroup.add(palm);

    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(fingerGeo, skinMat);
      finger.position.set(-0.026 + f * 0.0175, -0.008, 0.078);
      finger.rotation.x = 0.36;
      handGroup.add(finger);
    }
    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.position.set(-side * 0.044, -0.006, 0.042);
    thumb.rotation.y = side * 0.5;
    handGroup.add(thumb);
    consoleGroup.add(handGroup);

    return {
      shoulderOffset: new THREE.Vector3(side * 0.23, 0.45, 0.01),
      upperArmGroup,
      forearmGroup,
      handGroup,
      upperLen,
      lowerLen,
      poleDir: new THREE.Vector3(side * 0.82, -0.45, -0.35).normalize(),
    };
  };

  const leftArm = createArm(-1);
  const rightArm = createArm(1);

  // Hinged Hollywood DI ACES 2.0 Approval Clapperboard Slate (held in right hand in Phase 4!)
  const slateGroup = new THREE.Group();
  slateGroup.position.set(0.06, 0.12, 0.02);
  slateGroup.rotation.set(0.08, -0.24, 0.04);
  rightArm.handGroup.add(slateGroup);

  const slateBoardTex = createApprovalSlateTexture(registry);
  const clapperStripeTex = createClapperStripeTexture(registry);
  const slateFrontMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: slateBoardTex,
      emissive: new THREE.Color("#f59e0b"),
      emissiveMap: slateBoardTex,
      emissiveIntensity: 0.48,
      roughness: 0.32,
      metalness: 0.14,
    }),
  );
  const slateBackMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#1a1d24",
      roughness: 0.55,
      metalness: 0.25,
    }),
  );
  const clapperMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: clapperStripeTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: clapperStripeTex,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      metalness: 0.1,
    }),
  );

  const slateBodyGeo = registry.track(new THREE.BoxGeometry(0.42, 0.3, 0.022));
  const slateBody = new THREE.Mesh(slateBodyGeo, [
    slateBackMat,
    slateBackMat,
    slateBackMat,
    slateBackMat,
    slateFrontMat,
    slateBackMat,
  ]);
  slateBody.position.set(0, 0.12, 0);
  slateGroup.add(slateBody);

  const clapperPivot = new THREE.Group();
  clapperPivot.position.set(-0.21, 0.275, 0);
  slateGroup.add(clapperPivot);

  const clapperStickGeo = registry.track(new THREE.BoxGeometry(0.42, 0.056, 0.026));
  clapperStickGeo.translate(0.21, 0.028, 0);
  const clapperStick = new THREE.Mesh(clapperStickGeo, clapperMat);
  clapperPivot.add(clapperStick);

  // Low-profile angled OLED Waveform Scope Bar on left wing of grading desk
  const deskScopeTex = createDeskScopeBarTexture(registry);
  const deskScopeScreenMat = registry.track(
    new THREE.MeshBasicMaterial({ map: deskScopeTex }),
  );
  const deskScopeGroup = new THREE.Group();
  deskScopeGroup.position.set(-1.54, 0.94, 0.16);
  deskScopeGroup.rotation.set(-0.36, 0.34, 0);
  consoleGroup.add(deskScopeGroup);

  const scopeBezelGeo = registry.track(new THREE.BoxGeometry(0.62, 0.19, 0.028));
  const scopeBezel = new THREE.Mesh(scopeBezelGeo, obsidianMetalMat);
  const scopePlaneGeo = registry.track(new THREE.PlaneGeometry(0.57, 0.15));
  const scopePlane = new THREE.Mesh(scopePlaneGeo, deskScopeScreenMat);
  scopePlane.position.set(0, 0, 0.016);
  deskScopeGroup.add(scopeBezel, scopePlane);

  // =========================================================================
  // 2. OVERHEAD 4K DUAL-LASER PROJECTION BOOTH + FLOATING DUST-MOTE PRISMS
  //    + LIVE ACEScg CHROMATIC GAMUT WAVE RIBBONS
  // =========================================================================
  const beamEnhancementGroup = new THREE.Group();
  beamEnhancementGroup.name = "dual-laser-beam-living";
  scene.add(beamEnhancementGroup);

  // Overhead Glass Projection Booth Aperture Frame around ceiling projector (-1.95, 5.38, 2.0)
  const boothApertureGroup = new THREE.Group();
  boothApertureGroup.position.set(-1.95, 5.26, 1.46);
  roomGroup.add(boothApertureGroup);

  const boothFrameGeo = registry.track(new THREE.BoxGeometry(1.18, 0.46, 0.06));
  const boothGlassMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#7dd3fc",
      emissive: new THREE.Color("#0ea5e9"),
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.2,
      depthWrite: false,
    }),
  );
  const boothGlass = new THREE.Mesh(boothFrameGeo, boothGlassMat);
  boothApertureGroup.add(boothGlass);

  const emitterGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.068, 0.08, 16));
  const laserEmitterCyanMat = registry.track(
    new THREE.MeshBasicMaterial({ color: "#38bdf8" }),
  );
  const laserEmitterGoldMat = registry.track(
    new THREE.MeshBasicMaterial({ color: "#f59e0b" }),
  );
  const emitterL = new THREE.Mesh(emitterGeo, laserEmitterCyanMat);
  emitterL.rotation.x = Math.PI / 2 - 0.56;
  emitterL.position.set(-0.2, 0.02, -0.02);
  const emitterR = new THREE.Mesh(emitterGeo, laserEmitterGoldMat);
  emitterR.rotation.x = Math.PI / 2 - 0.56;
  emitterR.position.set(0.2, 0.02, -0.02);
  boothApertureGroup.add(emitterL, emitterR);

  // 44 Instanced Floating Optical Dust-Mote Prisms drifting inside the projector corridor (1 draw call!)
  const moteCount = 44;
  const moteGeo = registry.track(new THREE.OctahedronGeometry(0.024, 0));
  const moteMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const moteInstanced = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  moteInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const moteSeeds = new Float32Array(moteCount * 4);
  const moteInitColor = new THREE.Color();
  const prismPalette = ["#38bdf8", "#f59e0b", "#ec4899", "#e0f2fe", "#34d399"];
  for (let i = 0; i < moteCount; i++) {
    const tNorm = i / moteCount;
    const h1 = Math.sin(i * 12.9898) * 43758.5453;
    const r1 = h1 - Math.floor(h1);
    const h2 = Math.sin(i * 78.233 + 1.3) * 24634.6345;
    const r2 = h2 - Math.floor(h2);
    moteSeeds[i * 4] = tNorm;
    moteSeeds[i * 4 + 1] = r1 * Math.PI * 2; // radial angle
    moteSeeds[i * 4 + 2] = 0.25 + r2 * 0.75; // radius fraction
    moteSeeds[i * 4 + 3] = 0.65 + (i % 5) * 0.16; // scale
    moteInitColor.set(prismPalette[i % prismPalette.length]);
    moteInstanced.setColorAt(i, moteInitColor);
  }
  if (moteInstanced.instanceColor) {
    moteInstanced.instanceColor.needsUpdate = true;
  }
  beamEnhancementGroup.add(moteInstanced);

  // Live ACEScg Chromatic Gamut Wave (3 glowing spectral ribbons running from projector to cinema wall)
  const waveSamples = 32;
  const waveRibbonDefs = [
    { hex: "#f59e0b", phaseOff: 0.0, lateralOff: -0.18 },
    { hex: "#34d399", phaseOff: 2.09, lateralOff: 0.0 },
    { hex: "#38bdf8", phaseOff: 4.18, lateralOff: 0.18 },
  ] as const;

  const waveLines: {
    line: THREE.Line;
    positions: Float32Array;
    phaseOff: number;
    lateralOff: number;
    mat: THREE.LineBasicMaterial;
  }[] = [];

  for (const def of waveRibbonDefs) {
    const arr = new Float32Array(waveSamples * 3);
    const geo = registry.track(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    const mat = registry.track(
      new THREE.LineBasicMaterial({
        color: def.hex,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const line = new THREE.Line(geo, mat);
    beamEnhancementGroup.add(line);
    waveLines.push({
      line,
      positions: arr,
      phaseOff: def.phaseOff,
      lateralOff: def.lateralOff,
      mat,
    });
  }

  // =========================================================================
  // 3. FLOATING 3D CIE / ACES 3D LUT GAMUT CALIBRATION PROBE DRONE
  // =========================================================================
  const probeDroneGroup = new THREE.Group();
  probeDroneGroup.name = "cie-gamut-probe-drone";
  probeDroneGroup.position.set(-1.95, 2.38, -0.58);
  scene.add(probeDroneGroup);

  const probeTitaniumMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#cbd5e1",
      emissive: new THREE.Color("#1e293b"),
      emissiveIntensity: 0.24,
      roughness: 0.28,
      metalness: 0.78,
    }),
  );

  const probeCoreGeo = registry.track(new THREE.CylinderGeometry(0.11, 0.13, 0.24, 20));
  const probeCore = new THREE.Mesh(probeCoreGeo, obsidianMetalMat);
  probeCore.rotation.x = Math.PI / 2;
  probeCore.castShadow = true;
  probeDroneGroup.add(probeCore);

  const probeShellRingGeo = registry.track(new THREE.CylinderGeometry(0.128, 0.128, 0.09, 20));
  const probeShellRing = new THREE.Mesh(probeShellRingGeo, probeTitaniumMat);
  probeShellRing.rotation.x = Math.PI / 2;
  probeDroneGroup.add(probeShellRing);

  const probeBezelGeo = registry.track(new THREE.TorusGeometry(0.115, 0.018, 10, 28));
  const probeBezel = new THREE.Mesh(probeBezelGeo, bronzeMetalMat);
  probeBezel.position.set(0, 0, 0.12);
  probeDroneGroup.add(probeBezel);

  const probeLensMat = registry.track(
    new THREE.MeshBasicMaterial({ color: "#38bdf8" }),
  );
  const probeLensGeo = registry.track(new THREE.SphereGeometry(0.068, 14, 10));
  const probeLens = new THREE.Mesh(probeLensGeo, probeLensMat);
  probeLens.scale.set(1.0, 1.0, 0.45);
  probeLens.position.set(0, 0, 0.13);
  probeDroneGroup.add(probeLens);

  // Twin counter-rotating gimbal stabilizer rings around the drone
  const gimbalOuterGeo = registry.track(new THREE.TorusGeometry(0.22, 0.012, 8, 32));
  const gimbalOuter = new THREE.Mesh(gimbalOuterGeo, bronzeMetalMat);
  const gimbalInnerGeo = registry.track(new THREE.TorusGeometry(0.175, 0.01, 8, 28));
  const probeStatusRingMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: "#06b6d4",
      transparent: true,
      opacity: 0.9,
    }),
  );
  const gimbalInner = new THREE.Mesh(gimbalInnerGeo, probeStatusRingMat);
  probeDroneGroup.add(gimbalOuter, gimbalInner);

  // Twin sculpted wing micro-stabilizers
  const wingPodGeo = registry.track(new THREE.BoxGeometry(0.14, 0.032, 0.08));
  const thrusterDotGeo = registry.track(new THREE.CylinderGeometry(0.025, 0.03, 0.015, 12));
  const thrusterGlowMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(wingPodGeo, obsidianMetalMat);
    pod.position.set(side * 0.24, 0.01, -0.02);
    const thruster = new THREE.Mesh(thrusterDotGeo, thrusterGlowMat);
    thruster.position.set(side * 0.27, -0.018, -0.02);
    probeDroneGroup.add(pod, thruster);
  }

  // Forward Projected Cyan/Gold Spectrophotometric Calibration Rings + Optical Scan Cone
  const scanConeGeo = registry.track(
    new THREE.CylinderGeometry(0.055, 0.42, 0.68, 24, 1, true),
  );
  scanConeGeo.rotateX(Math.PI / 2);
  scanConeGeo.translate(0, 0, 0.46);
  const scanConeMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: "#06b6d4",
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const scanConeMesh = new THREE.Mesh(scanConeGeo, scanConeMat);
  probeDroneGroup.add(scanConeMesh);

  const scanRingCyanMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: "#22d3ee",
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const scanRingGoldMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: "#fbbf24",
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const scanRingOuterGeo = registry.track(new THREE.TorusGeometry(0.4, 0.013, 8, 36));
  const scanRingOuter = new THREE.Mesh(scanRingOuterGeo, scanRingCyanMat);
  scanRingOuter.position.set(0, 0, 0.78);

  const scanRingInnerGeo = registry.track(new THREE.TorusGeometry(0.24, 0.011, 8, 28));
  const scanRingInner = new THREE.Mesh(scanRingInnerGeo, scanRingGoldMat);
  scanRingInner.position.set(0, 0, 0.76);

  // Delicate 4-tick spectrophotometric crosshair reticle
  const tickGeo = registry.track(new THREE.BoxGeometry(0.014, 0.09, 0.008));
  const reticleGroup = new THREE.Group();
  reticleGroup.position.set(0, 0, 0.79);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, scanRingGoldMat);
    tick.position.set(Math.sin(ang) * 0.32, Math.cos(ang) * 0.32, 0);
    tick.rotation.z = -ang;
    reticleGroup.add(tick);
  }
  probeDroneGroup.add(scanRingOuter, scanRingInner, reticleGroup);

  // =========================================================================
  // 4. DOLBY VISION / ACES 2.0 MASTER APPROVED SEAL (Right Wing of Grading Desk)
  // =========================================================================
  const masterSealGroup = new THREE.Group();
  masterSealGroup.name = "dolby-aces-master-seal";
  masterSealGroup.position.set(1.66, 0.84, 0.22);
  masterSealGroup.rotation.y = -0.32;
  consoleGroup.add(masterSealGroup);

  const sealBaseGeo = registry.track(new THREE.CylinderGeometry(0.16, 0.2, 0.055, 24));
  const sealBase = new THREE.Mesh(sealBaseGeo, obsidianMetalMat);
  sealBase.position.set(0, 0.028, 0);
  const sealCollarGeo = registry.track(new THREE.TorusGeometry(0.17, 0.013, 10, 32));
  const sealCollar = new THREE.Mesh(sealCollarGeo, bronzeMetalMat);
  sealCollar.rotation.x = Math.PI / 2;
  sealCollar.position.set(0, 0.056, 0);
  const sealStemGeo = registry.track(new THREE.CylinderGeometry(0.02, 0.028, 0.16, 14));
  const sealStem = new THREE.Mesh(sealStemGeo, bronzeMetalMat);
  sealStem.position.set(0, 0.125, 0);
  masterSealGroup.add(sealBase, sealCollar, sealStem);

  const sealMedallionPivot = new THREE.Group();
  sealMedallionPivot.position.set(0, 0.3, 0);
  masterSealGroup.add(sealMedallionPivot);

  const sealTex = createMasterSealTexture(registry);
  const sealFaceMat = registry.track(
    new THREE.MeshBasicMaterial({
      map: sealTex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    }),
  );
  const sealDiscGeo = registry.track(new THREE.CircleGeometry(0.24, 32));
  const sealDisc = new THREE.Mesh(sealDiscGeo, sealFaceMat);
  sealMedallionPivot.add(sealDisc);

  const sealRingOuterGeo = registry.track(new THREE.TorusGeometry(0.265, 0.014, 10, 40));
  const sealGoldMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#fbbf24",
      emissive: new THREE.Color("#f59e0b"),
      emissiveIntensity: 0.9,
      roughness: 0.24,
      metalness: 0.85,
    }),
  );
  const sealRingOuter = new THREE.Mesh(sealRingOuterGeo, sealGoldMat);
  sealMedallionPivot.add(sealRingOuter);

  const sealFiligreeGeo = registry.track(new THREE.TorusGeometry(0.31, 0.008, 8, 8));
  const sealFiligreeMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: "#fde68a",
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const sealFiligree = new THREE.Mesh(sealFiligreeGeo, sealFiligreeMat);
  sealMedallionPivot.add(sealFiligree);

  const sealGlowGeo = registry.track(new THREE.CircleGeometry(0.38, 28));
  const sealGlowMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: "#f59e0b",
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const sealGlow = new THREE.Mesh(sealGlowGeo, sealGlowMat);
  sealGlow.position.set(0, 0, -0.02);
  sealMedallionPivot.add(sealGlow);

  // =========================================================================
  // PRE-ALLOCATED SCRATCH OBJECTS (ZERO PER-FRAME ALLOCATIONS!)
  // =========================================================================
  const upAxis = new THREE.Vector3(0, 1, 0);
  const sShoulder = new THREE.Vector3();
  const sTarget = new THREE.Vector3();
  const sToTarget = new THREE.Vector3();
  const sDir = new THREE.Vector3();
  const sBendAxis = new THREE.Vector3();
  const sPerp = new THREE.Vector3();
  const sElbow = new THREE.Vector3();
  const sSegDir = new THREE.Vector3();
  const sQuat = new THREE.Quaternion();
  const sDummy = new THREE.Object3D();
  const sBeamStart = new THREE.Vector3(-1.95, 5.15, 1.48);
  const sBeamEnd = new THREE.Vector3(-1.95, 2.34, -1.68);
  const sBeamVec = new THREE.Vector3();
  const sBeamRight = new THREE.Vector3();
  const sBeamUp = new THREE.Vector3();
  const sPoint = new THREE.Vector3();

  // Analytical 2-Bone Arm IK Solver (strictly zero allocations!)
  const solveTwoBoneArmIk = (
    arm: ArmRig,
    targetX: number,
    targetY: number,
    targetZ: number,
    handRoll: number,
  ): void => {
    // Transform shoulder from torsoPivot local space into consoleGroup space
    sShoulder.copy(arm.shoulderOffset);
    torsoPivot.localToWorld(sShoulder);
    consoleGroup.worldToLocal(sShoulder);

    sTarget.set(targetX, targetY, targetZ);
    sToTarget.subVectors(sTarget, sShoulder);
    const rawDist = sToTarget.length();
    const maxReach = arm.upperLen + arm.lowerLen - 0.015;
    const minReach = Math.abs(arm.upperLen - arm.lowerLen) + 0.06;
    const d = Math.max(minReach, Math.min(maxReach, rawDist));

    if (rawDist > 0.0001) {
      sDir.copy(sToTarget).multiplyScalar(1 / rawDist);
    } else {
      sDir.set(0, -1, 0);
    }

    // Law of cosines for shoulder bend angle
    const cosA =
      (arm.upperLen * arm.upperLen + d * d - arm.lowerLen * arm.lowerLen) /
      (2 * arm.upperLen * d);
    const clampedCos = Math.max(-1, Math.min(1, cosA));
    const sinA = Math.sqrt(Math.max(0, 1 - clampedCos * clampedCos));

    // Orthogonal bend direction aligned with outward elbow pole
    sPerp.copy(arm.poleDir).addScaledVector(sDir, -arm.poleDir.dot(sDir));
    if (sPerp.lengthSq() < 0.0001) {
      sBendAxis.set(1, 0, 0);
      sPerp.crossVectors(sDir, sBendAxis);
    }
    sPerp.normalize();

    sElbow
      .copy(sShoulder)
      .addScaledVector(sDir, arm.upperLen * clampedCos)
      .addScaledVector(sPerp, arm.upperLen * sinA);

    // Orient upper arm from shoulder -> elbow
    arm.upperArmGroup.position.copy(sShoulder);
    sSegDir.subVectors(sElbow, sShoulder).normalize();
    sQuat.setFromUnitVectors(upAxis, sSegDir);
    arm.upperArmGroup.quaternion.copy(sQuat);

    // Orient forearm from elbow -> hand target
    arm.forearmGroup.position.copy(sElbow);
    sSegDir.subVectors(sTarget, sElbow).normalize();
    sQuat.setFromUnitVectors(upAxis, sSegDir);
    arm.forearmGroup.quaternion.copy(sQuat);

    // Place hand cleanly at end of forearm
    arm.handGroup.position.copy(sElbow).addScaledVector(sSegDir, arm.lowerLen);
    arm.handGroup.rotation.set(0.18, handRoll, 0);
  };

  let projectorVisible = true;

  const setProjectorBeamVisible = (visible: boolean): void => {
    projectorVisible = visible;
    beamEnhancementGroup.visible = visible;
  };

  const update = (
    kinematics: CinemaKinematicsFrame,
    dt: number,
    elapsedSec: number,
    trackballMeshes: readonly [THREE.Mesh, THREE.Mesh, THREE.Mesh],
    trackballRingMats: readonly [THREE.ShaderMaterial, THREE.ShaderMaterial, THREE.ShaderMaterial],
    projectorBeamMesh: THREE.Mesh,
    projectorBeamMaterial: THREE.ShaderMaterial,
  ): void => {
    const col = kinematics.colorist;
    const proj = kinematics.projector;
    const probe = kinematics.probe;
    const seal = kinematics.seal;

    // 1. Update Master Colorist Posture, Breathing, Head Gaze, Blink & Smile
    torsoPivot.position.y = 0.66 + col.breathOffset;
    torsoPivot.rotation.set(col.torsoPitch, col.torsoYaw, 0);

    headPivot.rotation.set(col.headPitch, col.headYaw, col.headRoll);

    // Smooth blinking eyelids (-1.15 open -> +0.05 closed)
    const lidRotX = -1.15 + col.blinkFactor * 1.2;
    eyelidMeshes[0].rotation.x = lidRotX;
    eyelidMeshes[1].rotation.x = lidRotX;

    // Subtle eyebrow expression lift
    browMeshes[0].position.y = 0.042 + col.browLift;
    browMeshes[1].position.y = 0.042 + col.browLift;

    // Warm expressive smile scale
    const smileScale = 0.92 + col.smileLift * 0.16;
    smileGroup.scale.set(smileScale, 0.9 + col.smileLift * 0.15, 1.0);

    // Ensure world matrices are fresh before 2-bone arm IK reads torsoPivot.localToWorld
    torsoPivot.updateWorldMatrix(true, false);

    solveTwoBoneArmIk(
      leftArm,
      col.leftHandTarget[0],
      col.leftHandTarget[1],
      col.leftHandTarget[2],
      -0.18,
    );
    solveTwoBoneArmIk(
      rightArm,
      col.rightHandTarget[0],
      col.rightHandTarget[1],
      col.rightHandTarget[2],
      col.slateVisibleWeight > 0.35 ? -0.15 : 0.12,
    );

    // ACES 2.0 Approval Slate visibility & clapperboard snap in Phase 4
    const slateActive = col.slateVisibleWeight > 0.04;
    slateGroup.visible = slateActive;
    if (slateActive) {
      const sc = 0.35 + col.slateVisibleWeight * 0.65;
      slateGroup.scale.setScalar(sc);
      clapperPivot.rotation.z = col.slateClapAngle;
    }

    // 2. Spin the 3 Physical Illuminated Trackballs & Pulse Ring Glows in Sync!
    for (let i = 0; i < 3; i++) {
      const rate = col.trackballSpinRate[i];
      trackballMeshes[i].rotation.x += rate * dt * 0.95;
      trackballMeshes[i].rotation.z -= rate * dt * 0.65;
      const pulse = 1.08 + Math.min(0.65, rate * 0.22) * (0.7 + 0.3 * Math.sin(elapsedSec * 4.0 + i * 1.7));
      trackballRingMats[i].uniforms.uGlowStrength.value = pulse;
    }

    // 3. Volumetric 4K Dual-Laser Projector Beam, Dust-Mote Prisms & Live ACEScg Chromatic Wave
    projectorBeamMesh.rotation.z = proj.sweepYaw;
    projectorBeamMesh.rotation.x = 0.88 + proj.sweepPitch;
    projectorBeamMaterial.uniforms.uIntensity.value = proj.beamIntensity;
    projectorBeamMaterial.uniforms.uBeamColor.value.setRGB(
      proj.beamRgb[0],
      proj.beamRgb[1],
      proj.beamRgb[2],
    );

    beamEnhancementGroup.visible = projectorVisible;
    if (projectorVisible) {
      // Aim corridor from overhead projection lens to curved cinema wall center (with gentle sweep)
      sBeamEnd.set(
        -1.95 + proj.sweepYaw * 3.8,
        2.34 + proj.sweepPitch * 2.2,
        -1.66,
      );
      sBeamVec.subVectors(sBeamEnd, sBeamStart);
      sBeamRight.set(1, 0, 0);
      sBeamUp.crossVectors(sBeamRight, sBeamVec).normalize();

      // Update 44 floating optical dust-mote prisms along beam cone
      for (let i = 0; i < moteCount; i++) {
        const baseT = moteSeeds[i * 4];
        const ang0 = moteSeeds[i * 4 + 1];
        const radFrac = moteSeeds[i * 4 + 2];
        const sc = moteSeeds[i * 4 + 3];

        const tAlong = (baseT + elapsedSec * 0.055) % 1.0;
        const coneRadius = (0.14 + tAlong * 1.22) * radFrac;
        const ang = ang0 + elapsedSec * (0.35 + (i % 3) * 0.14);

        sPoint
          .copy(sBeamStart)
          .addScaledVector(sBeamVec, tAlong)
          .addScaledVector(sBeamRight, Math.cos(ang) * coneRadius)
          .addScaledVector(sBeamUp, Math.sin(ang) * coneRadius * 0.72);

        sDummy.position.copy(sPoint);
        sDummy.rotation.set(elapsedSec * 0.8 + i, elapsedSec * 1.1 + i * 0.5, 0);
        const fadeEdge = Math.sin(tAlong * Math.PI);
        sDummy.scale.setScalar(sc * (0.35 + 0.65 * fadeEdge));
        sDummy.updateMatrix();
        moteInstanced.setMatrixAt(i, sDummy.matrix);
      }
      moteInstanced.instanceMatrix.needsUpdate = true;

      // Update 3 ACEScg Chromatic Gamut Wave ribbons rippling along beam corridor
      for (let r = 0; r < waveLines.length; r++) {
        const ribbon = waveLines[r];
        const arr = ribbon.positions;
        for (let k = 0; k < waveSamples; k++) {
          const u = k / (waveSamples - 1);
          const env = Math.sin(u * Math.PI);
          const wave =
            Math.sin(u * 11.5 - elapsedSec * proj.waveSpeed + ribbon.phaseOff) *
            proj.waveAmplitude *
            (0.28 + 0.95 * u) *
            env;
          const lateral = ribbon.lateralOff * (0.25 + 1.65 * u);
          sPoint
            .copy(sBeamStart)
            .addScaledVector(sBeamVec, u)
            .addScaledVector(sBeamRight, lateral + wave * 0.85)
            .addScaledVector(sBeamUp, wave * 0.6);
          const o = k * 3;
          arr[o] = sPoint.x;
          arr[o + 1] = sPoint.y;
          arr[o + 2] = sPoint.z;
        }
        (ribbon.line.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
        ribbon.mat.opacity = 0.32 + proj.beamIntensity * 1.15;
      }
    }

    // 4. Floating 3D CIE / ACES Calibration Probe Drone + Projected Spectrophotometric Rings
    probeDroneGroup.position.set(probe.pos[0], probe.pos[1], probe.pos[2]);
    probeDroneGroup.rotation.set(probe.pitch, probe.yaw, probe.roll);

    gimbalOuter.rotation.set(probe.gimbalSpin * 0.7, probe.gimbalSpin * 0.45, 0);
    gimbalInner.rotation.set(-probe.gimbalSpin * 0.5, 0, probe.gimbalSpin * 0.9);

    probeStatusRingMat.color.setRGB(probe.probeRgb[0], probe.probeRgb[1], probe.probeRgb[2]);
    probeLensMat.color.setRGB(probe.probeRgb[0], probe.probeRgb[1], probe.probeRgb[2]);
    thrusterGlowMat.color.setRGB(probe.probeRgb[0], probe.probeRgb[1], probe.probeRgb[2]);

    const ringStr = probe.scanRingStrength;
    const pulseWave = 0.88 + 0.16 * Math.sin(probe.ringPulsePhase);
    scanConeMesh.visible = ringStr > 0.1;
    scanRingOuter.visible = ringStr > 0.1;
    scanRingInner.visible = ringStr > 0.1;
    reticleGroup.visible = ringStr > 0.1;

    scanConeMat.opacity = ringStr * 0.24;
    scanConeMat.color.setRGB(probe.probeRgb[0], probe.probeRgb[1], probe.probeRgb[2]);
    scanRingCyanMat.opacity = ringStr * 0.9;
    scanRingGoldMat.opacity = ringStr * 0.88;

    scanRingOuter.scale.setScalar(0.65 + ringStr * 0.4 * pulseWave);
    scanRingInner.scale.setScalar(0.6 + ringStr * 0.42 * (1.88 - pulseWave));
    reticleGroup.rotation.z = elapsedSec * 0.85;
    reticleGroup.scale.setScalar(0.75 + ringStr * 0.3);

    // 5. Dolby Vision / ACES 2.0 Master Approved Seal (Quiet standby in Phases 1-3, radiant gold in Phase 4)
    sealMedallionPivot.position.y = 0.29 + seal.elevationOffset * 1.2;
    const sealScale = 0.62 + seal.activeWeight * 0.44;
    sealMedallionPivot.scale.setScalar(sealScale);
    sealRingOuter.rotation.z = seal.haloSpin;
    sealFiligree.rotation.z = -seal.haloSpin * 1.4;
    sealGoldMat.emissiveIntensity = 0.14 + seal.activeWeight * 1.25 * seal.glowPulse;
    sealFaceMat.opacity = 0.28 + seal.activeWeight * 0.72;
    sealFiligreeMat.opacity = 0.08 + seal.activeWeight * 0.8;
    sealGlowMat.opacity = 0.02 + seal.activeWeight * 0.38 * seal.glowPulse;
  };

  return {
    coloristRoot,
    probeDroneGroup,
    masterSealGroup,
    beamEnhancementGroup,
    setProjectorBeamVisible,
    update,
  };
}
