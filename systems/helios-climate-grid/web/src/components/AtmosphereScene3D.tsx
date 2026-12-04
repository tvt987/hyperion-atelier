import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type {
  AtmosphereParams,
  AtmosphereResult,
  WakeArrayParams,
  WakeArrayResult,
} from "../engine/climatePhysics";
import type { CopyBundle } from "../data/i18n";

export type CameraPreset = "planet" | "offshore" | "cyclone";

interface AtmosphereScene3DProps {
  cameraPreset: CameraPreset;
  onSelectCamera: (preset: CameraPreset) => void;
  isPlaying: boolean;
  resetToken: number;
  atmosphereParams: AtmosphereParams;
  atmosphereResult: AtmosphereResult;
  wakeParams: WakeArrayParams;
  wakeResult: WakeArrayResult;
  copy: CopyBundle;
}

const CAMERA_TARGETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  planet: { pos: [0.6, 2.05, 7.25], target: [0, 0, 0] },
  cyclone: { pos: [2.55, 2.05, 3.85], target: [1.18, 1.08, 1.98] },
  offshore: { pos: [7.8, 4.9, 8.6], target: [0.3, 0.55, 0.1] },
};

const PLANET_RADIUS = 2.55;

function latLonToVec3(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const latRad = (latDeg * Math.PI) / 180;
  const lonRad = (lonDeg * Math.PI) / 180;
  const x = radius * Math.cos(latRad) * Math.sin(lonRad);
  const y = radius * Math.sin(latRad);
  const z = radius * Math.cos(latRad) * Math.cos(lonRad);
  return new THREE.Vector3(x, y, z);
}

function createPlanetSurfaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#10283D");
    grad.addColorStop(0.16, "#091827");
    grad.addColorStop(0.5, "#07131E");
    grad.addColorStop(0.84, "#091827");
    grad.addColorStop(1, "#10283D");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle atmospheric zonal heat bands
    ctx.fillStyle = "rgba(20, 184, 166, 0.08)";
    ctx.fillRect(0, 115, 1024, 48);
    ctx.fillRect(0, 345, 1024, 48);

    ctx.fillStyle = "rgba(245, 158, 11, 0.06)";
    ctx.fillRect(0, 210, 1024, 92);

    // Stylized tectonic landmass contours
    const continents: Array<Array<[number, number]>> = [
      // North America
      [
        [140, 88], [260, 74], [312, 128], [285, 184], [242, 224], [198, 212], [160, 165],
      ],
      // South America
      [
        [278, 246], [342, 266], [358, 326], [322, 412], [292, 405], [272, 320],
      ],
      // Europe + Eurasia
      [
        [478, 86], [568, 72], [748, 78], [860, 118], [826, 186], [760, 226], [685, 220],
        [635, 245], [572, 198], [492, 174], [468, 134],
      ],
      // Africa
      [
        [482, 198], [584, 206], [612, 272], [576, 368], [526, 376], [496, 298], [468, 242],
      ],
      // Australia
      [
        [784, 312], [872, 318], [886, 374], [818, 386], [776, 355],
      ],
      // Greenland
      [
        [360, 48], [435, 44], [428, 96], [372, 92],
      ],
    ];

    for (const poly of continents) {
      ctx.beginPath();
      poly.forEach(([x, y], idx) => {
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = "#112A40";
      ctx.fill();
      ctx.strokeStyle = "rgba(20, 184, 166, 0.55)";
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    // Subtle bathymetry latitude/longitude ticks on surface
    ctx.strokeStyle = "rgba(6, 182, 212, 0.14)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= 1024; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y <= 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === "function") {
      geometries.add(mesh.geometry);
    }
    const mat = mesh.material;
    if (mat) {
      const matList = Array.isArray(mat) ? mat : [mat];
      for (const m of matList) {
        materials.add(m);
        for (const val of Object.values(m)) {
          if (val && typeof val === "object" && "isTexture" in val) {
            textures.add(val as THREE.Texture);
          }
        }
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}

function buildJetstreamCurve(
  baseLatDeg: number,
  wavenumber: number,
  ampDeg: number,
  radius: number,
  phaseOffset: number
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const steps = 96;
  for (let i = 0; i < steps; i++) {
    const lon = (i / steps) * 360 - 180;
    const rad = (lon * Math.PI) / 180;
    const lat = Math.max(-76, Math.min(76, baseLatDeg + ampDeg * Math.sin(wavenumber * rad + phaseOffset)));
    pts.push(latLonToVec3(lat, lon, radius));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

export default function AtmosphereScene3D({
  cameraPreset,
  onSelectCamera,
  isPlaying,
  resetToken,
  atmosphereParams,
  atmosphereResult,
  wakeParams,
  wakeResult,
  copy,
}: AtmosphereScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const presetRef = useRef<CameraPreset>(cameraPreset);
  presetRef.current = cameraPreset;

  const atmoParamsRef = useRef(atmosphereParams);
  atmoParamsRef.current = atmosphereParams;

  const atmoResultRef = useRef(atmosphereResult);
  atmoResultRef.current = atmosphereResult;

  const wakeParamsRef = useRef(wakeParams);
  wakeParamsRef.current = wakeParams;

  const wakeResultRef = useRef(wakeResult);
  wakeResultRef.current = wakeResult;

  const cameraTargetPosRef = useRef(new THREE.Vector3(...CAMERA_TARGETS.planet.pos));
  const cameraLookTargetRef = useRef(new THREE.Vector3(...CAMERA_TARGETS.planet.target));
  const lerpActiveRef = useRef(false);

  const rebuildDynamicRef = useRef<(() => void) | null>(null);
  const rebuildOffshoreRef = useRef<(() => void) | null>(null);
  const switchModeRef = useRef<((preset: CameraPreset) => void) | null>(null);

  // Reduced-motion media query synchronization
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Trigger camera preset lerp whenever preset or resetToken changes
  useEffect(() => {
    const spec = CAMERA_TARGETS[cameraPreset];
    cameraTargetPosRef.current.set(...spec.pos);
    cameraLookTargetRef.current.set(...spec.target);
    lerpActiveRef.current = true;
    switchModeRef.current?.(cameraPreset);
  }, [cameraPreset, resetToken]);

  // Rebuild dynamic jetstream / cyclone ribbons when atmospheric parameters update
  useEffect(() => {
    rebuildDynamicRef.current?.();
  }, [
    atmosphereParams.latitudeDeg,
    atmosphereParams.rossbyWavenumber,
    atmosphereParams.cycloneCentralPressureHpa,
    atmosphereResult.geostrophicWindMs,
  ]);

  // Rebuild 3D offshore wind farm turbines & Jensen wake cones when wake parameters update
  useEffect(() => {
    rebuildOffshoreRef.current?.();
  }, [wakeResult, wakeParams.yawSteeringEnabled, wakeParams.layout, wakeParams.windDirectionDeg]);

  // Main Three.js Scene Lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x07111a, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    renderer.domElement.className = "helios-webgl-canvas";
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x07111a, 0.022);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160);
    camera.position.set(...CAMERA_TARGETS[presetRef.current].pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.6;
    controls.maxDistance = 22.0;
    controls.target.set(...CAMERA_TARGETS[presetRef.current].target);
    controls.update();

    const onControlStart = () => {
      lerpActiveRef.current = false;
    };
    controls.addEventListener("start", onControlStart);

    // Lighting rig: Deep observatory key + teal atmospheric rim + solar gold fill
    const ambient = new THREE.AmbientLight(0x88b4d6, 0.85);
    scene.add(ambient);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sunLight.position.set(10, 8, 9);
    scene.add(sunLight);

    const tealRim = new THREE.DirectionalLight(0x14b8a6, 1.35);
    tealRim.position.set(-9, -4, -6);
    scene.add(tealRim);

    const cyanFill = new THREE.PointLight(0x06b6d4, 1.4, 30);
    cyanFill.position.set(0, 6, 4);
    scene.add(cyanFill);

    // Subtle deep-space observatory starfield
    const starCount = 380;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 24 + (i % 19) * 1.4;
      const theta = ((i * 137.5) % 360) * (Math.PI / 180);
      const phi = Math.acos(1 - (2 * (i + 0.5)) / starCount);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.075,
      transparent: true,
      opacity: 0.45,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // =========================================================================
    // GROUP 1: 3D PLANETARY ATMOSPHERE, CORIOLIS JETSTREAM & CYCLONE EYE
    // =========================================================================
    const planetGroup = new THREE.Group();
    scene.add(planetGroup);

    const surfaceTex = createPlanetSurfaceTexture();
    const globeGeo = new THREE.SphereGeometry(PLANET_RADIUS, 64, 48);
    const globeMat = new THREE.MeshStandardMaterial({
      map: surfaceTex,
      roughness: 0.68,
      metalness: 0.14,
      emissive: new THREE.Color(0x092033),
      emissiveIntensity: 0.42,
    });
    const globeMesh = new THREE.Mesh(globeGeo, globeMat);
    planetGroup.add(globeMesh);

    // Translucent atmospheric Fresnel-like outer halo
    const atmoHaloGeo = new THREE.SphereGeometry(PLANET_RADIUS * 1.075, 48, 36);
    const atmoHaloMat = new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.11,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const atmoHalo = new THREE.Mesh(atmoHaloGeo, atmoHaloMat);
    planetGroup.add(atmoHalo);

    const innerGlowGeo = new THREE.SphereGeometry(PLANET_RADIUS * 1.025, 48, 36);
    const innerGlowMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    planetGroup.add(new THREE.Mesh(innerGlowGeo, innerGlowMat));

    // Observatory graticule wireframe overlay
    const graticuleGeo = new THREE.SphereGeometry(PLANET_RADIUS * 1.006, 24, 14);
    const graticuleMat = new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
    });
    planetGroup.add(new THREE.Mesh(graticuleGeo, graticuleMat));

    // Outer orbital telemetry compass ring
    const compassGeo = new THREE.TorusGeometry(PLANET_RADIUS * 1.32, 0.012, 8, 96);
    const compassMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.28,
    });
    const compassRing = new THREE.Mesh(compassGeo, compassMat);
    compassRing.rotation.x = Math.PI * 0.48;
    planetGroup.add(compassRing);

    // North Sea offshore beacon on globe surface
    const beaconPos = latLonToVec3(54.15, 18.0, PLANET_RADIUS * 1.02);
    const beaconGeo = new THREE.SphereGeometry(0.055, 14, 14);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
    const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    beaconMesh.position.copy(beaconPos);
    planetGroup.add(beaconMesh);

    const beaconRingGeo = new THREE.RingGeometry(0.08, 0.13, 24);
    const beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
    beaconRing.position.copy(beaconPos.clone().multiplyScalar(1.005));
    beaconRing.lookAt(beaconPos.clone().multiplyScalar(2.0));
    planetGroup.add(beaconRing);

    // Dynamic jetstream & cyclone sub-group (rebuilt cleanly on parameter update)
    const dynamicAtmoGroup = new THREE.Group();
    planetGroup.add(dynamicAtmoGroup);

    let jetCurves: THREE.CatmullRomCurve3[] = [];
    let jetParticles: THREE.Points | null = null;
    let jetParticleOffsets: Float32Array = new Float32Array(0);
    let cycloneGroup: THREE.Group | null = null;

    const buildDynamicAtmosphere = () => {
      while (dynamicAtmoGroup.children.length > 0) {
        const child = dynamicAtmoGroup.children[0];
        dynamicAtmoGroup.remove(child);
        disposeObjectTree(child);
      }

      const ap = atmoParamsRef.current;
      const ar = atmoResultRef.current;
      const waveAmp = 7.5 + (9 - ap.rossbyWavenumber) * 1.25;
      const baseLat = Math.abs(ap.latitudeDeg) < 12 ? 36 : ap.latitudeDeg;

      // Primary Jetstream Teal ribbon
      const primaryCurve = buildJetstreamCurve(
        baseLat,
        ap.rossbyWavenumber,
        waveAmp,
        PLANET_RADIUS * 1.052,
        0.0
      );
      // Secondary Solar Gold subtropical thermal ribbon
      const secondaryCurve = buildJetstreamCurve(
        baseLat >= 0 ? Math.max(18, baseLat - 17) : Math.min(-18, baseLat + 17),
        Math.max(3, ap.rossbyWavenumber - 1),
        waveAmp * 0.72,
        PLANET_RADIUS * 1.044,
        1.15
      );
      // Opposite hemisphere polar counter-jet (Offshore Cyan)
      const polarCurve = buildJetstreamCurve(
        baseLat >= 0 ? -46 : 46,
        Math.min(7, ap.rossbyWavenumber + 1),
        waveAmp * 0.65,
        PLANET_RADIUS * 1.048,
        2.1
      );

      jetCurves = [primaryCurve, secondaryCurve, polarCurve];

      const ribbonSpecs: Array<{ curve: THREE.CatmullRomCurve3; color: number; radius: number; opacity: number }> = [
        { curve: primaryCurve, color: 0x14b8a6, radius: 0.042, opacity: 0.92 },
        { curve: secondaryCurve, color: 0xf59e0b, radius: 0.028, opacity: 0.85 },
        { curve: polarCurve, color: 0x06b6d4, radius: 0.024, opacity: 0.62 },
      ];

      for (const spec of ribbonSpecs) {
        const tubeGeo = new THREE.TubeGeometry(spec.curve, 140, spec.radius, 8, true);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: spec.opacity,
        });
        dynamicAtmoGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
      }

      // Luminous tracer particles flowing along jetstreams
      const pCount = 240;
      const pPos = new Float32Array(pCount * 3);
      const pCol = new Float32Array(pCount * 3);
      jetParticleOffsets = new Float32Array(pCount);
      const cTeal = new THREE.Color(0x2dd4bf);
      const cGold = new THREE.Color(0xfbbf24);
      const cCyan = new THREE.Color(0x22d3ee);

      for (let i = 0; i < pCount; i++) {
        const t = (i % 80) / 80;
        jetParticleOffsets[i] = t;
        const curveIdx = i < 120 ? 0 : i < 190 ? 1 : 2;
        const pt = jetCurves[curveIdx].getPointAt(t);
        pPos[i * 3] = pt.x;
        pPos[i * 3 + 1] = pt.y;
        pPos[i * 3 + 2] = pt.z;
        const col = curveIdx === 0 ? cTeal : curveIdx === 1 ? cGold : cCyan;
        pCol[i * 3] = col.r;
        pCol[i * 3 + 1] = col.g;
        pCol[i * 3 + 2] = col.b;
      }

      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
      pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
      const pMat = new THREE.PointsMaterial({
        size: 0.088,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      jetParticles = new THREE.Points(pGeo, pMat);
      dynamicAtmoGroup.add(jetParticles);

      // Spiraling Cyclone Coral Eye Assembly positioned visibly on front-right quadrant
      cycloneGroup = new THREE.Group();
      const eyeCenter = latLonToVec3(25.0, 31.0, PLANET_RADIUS * 1.036);
      cycloneGroup.position.copy(eyeCenter);
      cycloneGroup.lookAt(eyeCenter.clone().multiplyScalar(2.0));

      const intensityScale = 0.72 + Math.min(0.75, ar.cyclonePressureDeficitHpa / 110.0);

      // Calm eye inner wall + Cyclone Coral ring
      const eyeCoreGeo = new THREE.CircleGeometry(0.11 * intensityScale, 24);
      const eyeCoreMat = new THREE.MeshBasicMaterial({
        color: 0x07111a,
        side: THREE.DoubleSide,
      });
      cycloneGroup.add(new THREE.Mesh(eyeCoreGeo, eyeCoreMat));

      const eyeWallGeo = new THREE.TorusGeometry(0.16 * intensityScale, 0.036, 10, 36);
      const eyeWallMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.96,
      });
      cycloneGroup.add(new THREE.Mesh(eyeWallGeo, eyeWallMat));

      // 5 spiral rainband arms in Cyclone Coral hugging planetary sphere curvature
      const spinSign = ap.latitudeDeg >= 0 ? 1 : -1;
      for (let arm = 0; arm < 5; arm++) {
        const armAngle0 = (arm / 5) * Math.PI * 2;
        const armPts: THREE.Vector3[] = [];
        for (let s = 0; s <= 24; s++) {
          const frac = s / 24;
          const rSpiral = (0.14 + frac * 0.44) * intensityScale;
          const theta = armAngle0 + spinSign * frac * Math.PI * 2.15;
          const zCurve = -0.15 * frac * frac;
          armPts.push(new THREE.Vector3(Math.cos(theta) * rSpiral, Math.sin(theta) * rSpiral, zCurve));
        }
        const armCurve = new THREE.CatmullRomCurve3(armPts);
        const armGeo = new THREE.TubeGeometry(armCurve, 28, 0.019 * (1 - arm * 0.05), 6, false);
        const armMat = new THREE.MeshBasicMaterial({
          color: arm % 2 === 0 ? 0xf43f5e : 0xfb7185,
          transparent: true,
          opacity: 0.84 - arm * 0.07,
        });
        cycloneGroup.add(new THREE.Mesh(armGeo, armMat));
      }

      // Outer golden warm-core spiral halo
      const haloRingGeo = new THREE.RingGeometry(0.24 * intensityScale, 0.31 * intensityScale, 32);
      const haloRingMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
      });
      cycloneGroup.add(new THREE.Mesh(haloRingGeo, haloRingMat));

      dynamicAtmoGroup.add(cycloneGroup);
    };

    buildDynamicAtmosphere();
    rebuildDynamicRef.current = buildDynamicAtmosphere;

    // =========================================================================
    // GROUP 2: 3D OFFSHORE WIND FARM TURBINE ARRAY & JENSEN WAKE CONES
    // =========================================================================
    const offshoreGroup = new THREE.Group();
    scene.add(offshoreGroup);

    // Marine ocean deck & bathymetry grid
    const oceanGeo = new THREE.PlaneGeometry(24, 20, 32, 32);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x081a2a,
      roughness: 0.34,
      metalness: 0.55,
      emissive: new THREE.Color(0x04121f),
      emissiveIntensity: 0.5,
    });
    const oceanPlane = new THREE.Mesh(oceanGeo, oceanMat);
    oceanPlane.rotation.x = -Math.PI / 2;
    oceanPlane.position.y = 0;
    offshoreGroup.add(oceanPlane);

    const gridHelper = new THREE.GridHelper(22, 22, 0x06b6d4, 0x102a42);
    gridHelper.position.y = 0.015;
    offshoreGroup.add(gridHelper);

    const turbinesContainer = new THREE.Group();
    offshoreGroup.add(turbinesContainer);

    interface SpinningRotor {
      hub: THREE.Group;
      speedRadS: number;
    }
    let spinningRotors: SpinningRotor[] = [];

    const buildOffshoreArray = () => {
      while (turbinesContainer.children.length > 0) {
        const child = turbinesContainer.children[0];
        turbinesContainer.remove(child);
        disposeObjectTree(child);
      }
      spinningRotors = [];

      const wr = wakeResultRef.current;
      const wp = wakeParamsRef.current;
      const turbines = wr.turbines;
      if (turbines.length === 0) return;

      const xs = turbines.map((t) => t.xM);
      const ys = turbines.map((t) => t.yM);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const scaleM = 1.0 / 520.0; // Map thousands of meters cleanly onto ~10-unit 3D ocean stage

      const towerGeo = new THREE.CylinderGeometry(0.032, 0.058, 1.05, 10);
      const collarGeo = new THREE.CylinderGeometry(0.068, 0.072, 0.24, 10);
      const nacelleGeo = new THREE.BoxGeometry(0.24, 0.095, 0.1);
      const bladeGeo = new THREE.BoxGeometry(0.022, 0.48, 0.042);
      bladeGeo.translate(0, 0.24, 0);

      const towerMat = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.35,
        metalness: 0.45,
      });
      const collarMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.4,
        metalness: 0.35,
        emissive: new THREE.Color(0x78350f),
        emissiveIntensity: 0.3,
      });
      const bladeMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.28,
        metalness: 0.3,
      });

      const windAngleRad = (wp.windDirectionDeg * Math.PI) / 180;
      const coneLenWorld = Math.max(1.5, wp.streamwiseSpacingD * wp.rotorDiameterM * 0.9 * scaleM);
      const rotorRadiusWorld = 0.44;

      for (const t of turbines) {
        const px = (t.xM - cx) * scaleM;
        const pz = (t.yM - cy) * scaleM;

        const unit = new THREE.Group();
        unit.position.set(px, 0, pz);

        // Offshore yellow monopile transition piece
        const collar = new THREE.Mesh(collarGeo, collarMat);
        collar.position.y = 0.12;
        unit.add(collar);

        // White tubular tower
        const tower = new THREE.Mesh(towerGeo, towerMat);
        tower.position.y = 0.72;
        unit.add(tower);

        // Yawing nacelle + spinning 3-blade rotor assembly
        const yawPivot = new THREE.Group();
        yawPivot.position.y = 1.24;
        yawPivot.rotation.y = -windAngleRad + (t.yawDeg * Math.PI) / 180;

        const nacelle = new THREE.Mesh(nacelleGeo, towerMat);
        yawPivot.add(nacelle);

        // Status LED reflecting local wake deficit
        const ledColor =
          t.wakeDeficitPct > 16 ? 0xf43f5e : t.wakeDeficitPct > 6 ? 0xf59e0b : 0x14b8a6;
        const ledGeo = new THREE.SphereGeometry(0.036, 8, 8);
        const ledMat = new THREE.MeshBasicMaterial({ color: ledColor });
        const led = new THREE.Mesh(ledGeo, ledMat);
        led.position.set(0, 0.08, 0);
        yawPivot.add(led);

        const rotorHub = new THREE.Group();
        rotorHub.position.set(-0.14, 0, 0);
        for (let b = 0; b < 3; b++) {
          const blade = new THREE.Mesh(bladeGeo, bladeMat);
          blade.rotation.x = (b * Math.PI * 2) / 3;
          rotorHub.add(blade);
        }
        yawPivot.add(rotorHub);
        unit.add(yawPivot);

        spinningRotors.push({
          hub: rotorHub,
          speedRadS: Math.max(0.6, t.inflowMs * 0.42),
        });

        // Translucent Offshore Cyan Jensen Wake Cone extending downstream (+X in wind frame)
        // Deflects visibly along Z when Yaw Wake-Steering is active!
        const endRadiusWorld = rotorRadiusWorld * (1 + 2 * wp.wakeDecayK * wp.streamwiseSpacingD * 0.9);
        const coneGeo = new THREE.CylinderGeometry(
          rotorRadiusWorld * 0.88,
          Math.min(1.15, endRadiusWorld * 0.85),
          coneLenWorld,
          18,
          1,
          true
        );
        // Orient cylinder axis from Y to +X downstream
        coneGeo.rotateZ(-Math.PI / 2);
        coneGeo.translate(coneLenWorld / 2, 0, 0);

        const isSteered = wp.yawSteeringEnabled && t.yawDeg > 0.5;
        const wakeColor = isSteered ? 0x06b6d4 : t.row < wp.rows - 1 ? 0x14b8a6 : 0x38bdf8;
        const wakeMat = new THREE.MeshBasicMaterial({
          color: wakeColor,
          transparent: true,
          opacity: isSteered ? 0.24 : 0.19,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });

        const wakeHolder = new THREE.Group();
        wakeHolder.position.set(0.08, 1.24, 0);
        const deflectAngle = Math.atan2(t.wakeDeflectionM * scaleM * 2.1, coneLenWorld);
        wakeHolder.rotation.y = -windAngleRad - deflectAngle;

        const wakeCone = new THREE.Mesh(coneGeo, wakeMat);
        wakeHolder.add(wakeCone);

        // Glowing wake centerline filament showing lateral deflection clearly
        const linePts = [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(coneLenWorld, 0, 0),
        ];
        const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
        const lineMat = new THREE.LineBasicMaterial({
          color: isSteered ? 0x22d3ee : 0x14b8a6,
          transparent: true,
          opacity: isSteered ? 0.78 : 0.42,
        });
        wakeHolder.add(new THREE.Line(lineGeo, lineMat));

        unit.add(wakeHolder);
        turbinesContainer.add(unit);
      }
    };

    buildOffshoreArray();
    rebuildOffshoreRef.current = buildOffshoreArray;

    const applyModeVisibility = (preset: CameraPreset) => {
      const showOffshore = preset === "offshore";
      planetGroup.visible = !showOffshore;
      offshoreGroup.visible = showOffshore;
    };
    applyModeVisibility(presetRef.current);
    switchModeRef.current = applyModeVisibility;

    // ResizeObserver for crisp responsive viewport
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, Math.floor(entry.contentRect.width));
        const h = Math.max(300, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    // Wave 9 60 FPS: visibilitychange + IntersectionObserver rAF gating + 500ms DOM-ref FPS pill
    let rafId = 0;
    let isDocumentVisible = !document.hidden;
    let isInViewport = true;
    let lastTimeMs = performance.now();
    let fpsFrames = 0;
    let fpsWindowStart = performance.now();
    let elapsedSim = 0;

    const animate = (now: number) => {
      if (!isDocumentVisible || !isInViewport) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);

      const rawDt = (now - lastTimeMs) / 1000;
      lastTimeMs = now;
      const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);

      const motionScale = reducedMotionRef.current ? 0.15 : 1.0;

      // Smooth exponential camera lerp: 1 - Math.exp(-k * dt)
      if (lerpActiveRef.current) {
        const alpha = reducedMotionRef.current ? 1.0 : 1 - Math.exp(-5.6 * dt);
        camera.position.lerp(cameraTargetPosRef.current, alpha);
        controls.target.lerp(cameraLookTargetRef.current, alpha);
        if (
          camera.position.distanceTo(cameraTargetPosRef.current) < 0.015 &&
          controls.target.distanceTo(cameraLookTargetRef.current) < 0.015
        ) {
          camera.position.copy(cameraTargetPosRef.current);
          controls.target.copy(cameraLookTargetRef.current);
          lerpActiveRef.current = false;
        }
      }

      if (isPlayingRef.current) {
        elapsedSim += dt * motionScale;

        if (planetGroup.visible) {
          // Gentle planetary rotation when in PLANET overview (freeze slowly in CYCLONE focus)
          if (presetRef.current === "planet") {
            planetGroup.rotation.y += dt * 0.11 * motionScale;
          }
          compassRing.rotation.z += dt * 0.07 * motionScale;

          // Pulsing offshore North Sea marker
          const pulse = 1.0 + 0.28 * Math.sin(elapsedSim * 3.4);
          beaconRing.scale.set(pulse, pulse, 1);

          // Spin cyclone spiral rainbands in Coriolis hemisphere direction
          if (cycloneGroup) {
            const spinDir = atmoParamsRef.current.latitudeDeg >= 0 ? 1 : -1;
            const spinRate = 0.8 + atmoResultRef.current.cyclonePeakWindMs * 0.025;
            cycloneGroup.rotation.z += spinDir * spinRate * dt * motionScale;
          }

          // Stream particles along the 3 Coriolis Rossby jetstream ribbons
          if (jetParticles && jetCurves.length === 3) {
            const posAttr = jetParticles.geometry.getAttribute("position") as THREE.BufferAttribute;
            const speedFrac = (0.045 + atmoResultRef.current.geostrophicWindMs * 0.0014) * dt * motionScale;
            for (let i = 0; i < jetParticleOffsets.length; i++) {
              let t = jetParticleOffsets[i] + speedFrac * (i < 120 ? 1.0 : i < 190 ? 0.82 : 0.7);
              if (t >= 1.0) t -= 1.0;
              jetParticleOffsets[i] = t;
              const curveIdx = i < 120 ? 0 : i < 190 ? 1 : 2;
              const pt = jetCurves[curveIdx].getPointAt(t);
              posAttr.setXYZ(i, pt.x, pt.y, pt.z);
            }
            posAttr.needsUpdate = true;
          }
        } else {
          // Spin all offshore wind turbine rotors proportionally to local Jensen-waked inflow velocity
          for (const rotor of spinningRotors) {
            rotor.hub.rotation.x += rotor.speedRadS * dt * motionScale;
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Throttled 500ms DOM-ref Live FPS / Frame-Time telemetry pill (zero React re-renders)
      fpsFrames += 1;
      const windowMs = now - fpsWindowStart;
      if (windowMs >= 500) {
        const fps = Math.round((fpsFrames * 1000) / windowMs);
        const avgFrameMs = windowMs / Math.max(1, fpsFrames);
        if (fpsPillRef.current) {
          fpsPillRef.current.textContent = `${fps} FPS | ${avgFrameMs.toFixed(1)} ms`;
        }
        fpsFrames = 0;
        fpsWindowStart = now;
      }
    };

    const startLoop = () => {
      if (rafId === 0 && isDocumentVisible && isInViewport) {
        lastTimeMs = performance.now();
        fpsWindowStart = lastTimeMs;
        fpsFrames = 0;
        rafId = requestAnimationFrame(animate);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      isDocumentVisible = !document.hidden;
      if (isDocumentVisible) startLoop();
      else stopLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        isInViewport = visible;
        if (visible) startLoop();
        else stopLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    startLoop();

    return () => {
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      io.disconnect();
      resizeObserver.disconnect();
      controls.removeEventListener("start", onControlStart);
      controls.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      container.replaceChildren();
    };
  }, []);

  return (
    <section className="stage-shell" aria-label="3D Atmospheric and Offshore Wind Stage">
      <div className="stage-topbar">
        <div className="camera-pills" role="group" aria-label="3D Camera Presets">
          {(["planet", "offshore", "cyclone"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              className={`cam-pill ${cameraPreset === preset ? "cam-pill-active" : ""}`}
              onClick={() => onSelectCamera(preset)}
              aria-pressed={cameraPreset === preset}
            >
              {copy.camera[preset]}
            </button>
          ))}
        </div>

        <div className="stage-telemetry-pills">
          {reducedMotion && <span className="meta-pill meta-pill-amber">{copy.status.reducedMotionNote}</span>}
          <span className="meta-pill meta-pill-teal" ref={fpsPillRef}>
            60 FPS | 16.6 ms
          </span>
        </div>
      </div>

      {webglFailed ? (
        <div className="webgl-fallback" role="img" aria-label={copy.status.webglFallbackTitle}>
          <svg viewBox="0 0 640 340" className="fallback-svg">
            <rect width="640" height="340" rx="12" fill="#07111A" />
            <circle cx="320" cy="170" r="112" fill="#0F1E2E" stroke="#14B8A6" strokeWidth="2" />
            <ellipse cx="320" cy="150" rx="126" ry="34" fill="none" stroke="#14B8A6" strokeWidth="3" />
            <ellipse cx="320" cy="196" rx="118" ry="26" fill="none" stroke="#F59E0B" strokeWidth="2.2" />
            <circle cx="378" cy="142" r="24" fill="none" stroke="#F43F5E" strokeWidth="3" strokeDasharray="6 4" />
            <circle cx="378" cy="142" r="7" fill="#F43F5E" />
            <text x="320" y="308" textAnchor="middle" fill="#94A3B8" fontSize="13">
              {copy.status.webglFallbackTitle}
            </text>
          </svg>
          <p className="fallback-caption">{copy.status.webglFallbackDesc}</p>
        </div>
      ) : (
        <div className="webgl-viewport" ref={mountRef} />
      )}

      <div className="stage-hud-footer">
        <div className="hud-chip">
          <span className="hud-dot hud-dot-teal" />
          <span>
            {copy.kpi.geostrophicJet}: <strong>{atmosphereResult.geostrophicWindMs.toFixed(1)} m/s</strong>
          </span>
        </div>
        <div className="hud-chip">
          <span className="hud-dot hud-dot-coral" />
          <span>
            {copy.kpi.cyclonePeak}: <strong>{atmosphereResult.cyclonePeakWindKmh.toFixed(0)} km/h</strong>
          </span>
        </div>
        <div className="hud-chip">
          <span className="hud-dot hud-dot-cyan" />
          <span>
            {copy.kpi.yawSteeringGain}: <strong>+{wakeResult.yawSteeringAepGainPct.toFixed(2)}%</strong>
          </span>
        </div>
        <div className="hud-chip">
          <span className="hud-dot hud-dot-gold" />
          <span>
            {copy.status.regimes[atmosphereResult.synopticRegime] ?? atmosphereResult.synopticRegime}
          </span>
        </div>
      </div>
    </section>
  );
}
