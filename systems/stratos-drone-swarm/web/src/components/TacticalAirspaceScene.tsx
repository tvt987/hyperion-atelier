import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CANYON_WATER_Y,
  HoverCalloutManager,
  SkyDiurnalPMREM,
  StudioStageRuntime,
  bakeAlpineTerrainDataTexture,
  buildAlpineCanyonTerrainGeometry,
  buildAlpineRiverGeometry,
  buildBlurredRotorDiscGeometry,
  buildForwardRadarOutpostGroup,
  buildLivingSwarmActorsRig,
  buildMobileEwJammerTruckGroup,
  buildMultiTierConiferGeometry,
  buildNavStrobeHaloGeometry,
  buildSculptedAlpineBoulderGeometry,
  buildSculptedTiltrotorUavGeometry,
  buildSpruceTrunkGeometry,
  buildUwbAnchorTowersGroup,
  buildWindShearRibbonGeometry,
  createAlpineGlacialWaterMaterial,
  createArchitecturalConcretePbr,
  createAtmosphericSkyMaterial,
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createForgedCarbonPbr,
  createTerrainHeightSplatPbr,
  createTerrainSplatFogMaterial,
  createVioFailoverCutawayMaterial,
  createVolumetricFieldMaterial,
  createWindShearLidarMaterial,
  evaluateAlpineTacticalAtmosphere,
  sampleAlpineCanyonHeight,
  sampleCanyonRiverCenterX,
  updateSkyUniforms,
  updateVolumetricFieldUniforms,
  type AlpineAtmospherePreset,
  type CalloutAnchor,
} from '../graphics';
import {
  CBF_HAZARD_CENTER,
  CBF_HAZARD_RADIUS_M,
  SWARM_ACTIVITY_PHASES,
  SwarmActivityDirector,
  type SwarmActivityPhaseId,
} from '../engines/swarmActivityDirector';
import { SwarmAudioFoleyEngine } from '../engines/swarmAudioFoley';
import {
  SwarmGuidedTourController,
  type SwarmTourStopId,
  type TourVec3,
} from '../engines/swarmGuidedTour';
import {
  adjustSlotAroundJamming,
  computeOrcaVelocity3d,
  generateFormationSlots,
} from '../engine/swarmPhysics';
import type {
  CameraPreset,
  DroneState,
  FormationType,
  JammingConfig,
  UwbMeshLink,
  Vec3,
} from '../engine/types';
import { UWB_GROUND_ANCHORS, type Tuple3 } from '../engine/uwbSlam';
import type { Translations } from '../i18n/translations';

export interface TacticalAirspaceSceneProps {
  drones: DroneState[];
  uwbLinks: UwbMeshLink[];
  formation: FormationType;
  jamming: JammingConfig;
  safetyRadiusM: number;
  uwbRangeM: number;
  liveMotion: boolean;
  showUwbLinks: boolean;
  showLidarAndWind: boolean;
  vioCutawayActive: boolean;
  atmospherePreset: AlpineAtmospherePreset;
  cameraPreset: CameraPreset;
  selectedDroneIdx: number | null;
  cameraResetSignal?: number;
  externalPaused?: boolean;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onAtmosphereChange: (preset: AlpineAtmospherePreset) => void;
  onVioCutawayToggle: () => void;
  onRepositionJammer: (center: Vec3) => void;
  onToggleDroneByzantine: (droneIdx: number) => void;
  t: Translations;
}

const MAX_DRONES = 64;
const MAX_ROTORS = MAX_DRONES * 4;
const MAX_LINE_SEGMENTS = 640;

const COLOR_EMERALD = 0x34d399;
const COLOR_ICE_CYAN = 0x38bdf8;
const COLOR_GOLD = 0xfbbf24;
const COLOR_CRIMSON = 0xf43f5e;

const ROTOR_LOCAL_OFFSETS: ReadonlyArray<readonly [number, number, number]> = [
  [-1.18, 0.3, -1.12],
  [1.18, 0.3, -1.12],
  [-1.18, 0.3, 1.16],
  [1.18, 0.3, 1.16],
];

function SvgRadarFallback({
  drones,
  uwbLinks,
  jamming,
  showUwbLinks,
  t,
}: {
  drones: DroneState[];
  uwbLinks: UwbMeshLink[];
  jamming: JammingConfig;
  showUwbLinks: boolean;
  t: Translations;
}) {
  const mapCoord = (v: number) => 220 + v * 2.15;
  const droneMap = useMemo(() => {
    const m = new Map<string, DroneState>();
    for (const d of drones) m.set(d.id, d);
    return m;
  }, [drones]);

  return (
    <div className="radar-fallback-box">
      <svg
        viewBox="0 0 440 440"
        style={{ width: '100%', height: '100%', maxHeight: '460px' }}
        role="img"
        aria-label={t.scene.webglFallbackNote}
      >
        <rect width="440" height="440" fill="#0B0E0C" />
        {[55, 110, 165].map((r) => (
          <circle
            key={r}
            cx="220"
            cy="220"
            r={r}
            fill="none"
            stroke="#34D399"
            strokeOpacity="0.22"
            strokeDasharray="4 4"
          />
        ))}
        {UWB_GROUND_ANCHORS.map((a, idx) => (
          <rect
            key={idx}
            x={mapCoord(a[0]) - 4}
            y={mapCoord(a[2]) - 4}
            width="8"
            height="8"
            fill="#38BDF8"
            fillOpacity="0.85"
          />
        ))}
        {jamming.enabled && (
          <circle
            cx={mapCoord(jamming.center.x)}
            cy={mapCoord(jamming.center.z)}
            r={jamming.radius_m * 2.15}
            fill="#F43F5E"
            fillOpacity="0.18"
            stroke="#F43F5E"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
        )}
        {showUwbLinks &&
          uwbLinks.slice(0, 140).map((lk, idx) => {
            const s = droneMap.get(lk.source_id);
            const d = droneMap.get(lk.target_id);
            if (!s || !d) return null;
            return (
              <line
                key={idx}
                x1={mapCoord(s.position.x)}
                y1={mapCoord(s.position.z)}
                x2={mapCoord(d.position.x)}
                y2={mapCoord(d.position.z)}
                stroke={lk.healthy ? '#38BDF8' : '#F43F5E'}
                strokeOpacity={0.28}
                strokeWidth="0.9"
              />
            );
          })}
        {drones.map((d) => (
          <circle
            key={d.id}
            cx={mapCoord(d.position.x)}
            cy={mapCoord(d.position.z)}
            r="3.8"
            fill={
              d.role === 'QUARANTINED'
                ? '#F43F5E'
                : d.nav_mode === 'UWB_SLAM_FALLBACK'
                  ? '#38BDF8'
                  : '#34D399'
            }
          />
        ))}
      </svg>
    </div>
  );
}

export default function TacticalAirspaceScene({
  drones,
  uwbLinks,
  formation,
  jamming,
  safetyRadiusM,
  uwbRangeM,
  liveMotion,
  showUwbLinks,
  showLidarAndWind,
  vioCutawayActive,
  atmospherePreset,
  cameraPreset,
  selectedDroneIdx,
  cameraResetSignal = 0,
  externalPaused = false,
  onCameraPresetChange,
  onAtmosphereChange,
  onVioCutawayToggle,
  onRepositionJammer,
  onToggleDroneByzantine,
  t,
}: TacticalAirspaceSceneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const liveReadoutRef = useRef<HTMLSpanElement | null>(null);
  const calloutCardRef = useRef<HTMLDivElement | null>(null);
  const calloutTitleRef = useRef<HTMLDivElement | null>(null);
  const calloutSubRef = useRef<HTMLDivElement | null>(null);
  const calloutBadgeRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [activityPhase, setActivityPhase] = useState<SwarmActivityPhaseId>('swarm_launch');
  const [autoCycle, setAutoCycle] = useState<boolean>(true);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStopIndex, setTourStopIndex] = useState<number>(0);
  const [tourStopId, setTourStopId] = useState<SwarmTourStopId>('swarm_hive_ridge');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const directorRef = useRef<SwarmActivityDirector | null>(null);
  const audioRef = useRef<SwarmAudioFoleyEngine | null>(null);
  const tourActionsRef = useRef<{
    toggle: () => void;
    next: () => void;
    prev: () => void;
    cancel: () => void;
  } | null>(null);

  const callbacksRef = useRef({
    onRepositionJammer,
    onToggleDroneByzantine,
    onActivityPhaseSync: (phase: SwarmActivityPhaseId) => setActivityPhase(phase),
    onAutoCycleSync: (enabled: boolean) => setAutoCycle(enabled),
    onTourStateSync: (active: boolean, stopIndex: number, stopId: SwarmTourStopId) => {
      startTransition(() => {
        setTourActive(active);
        setTourStopIndex(stopIndex);
        setTourStopId(stopId);
      });
    },
  });
  callbacksRef.current = {
    onRepositionJammer,
    onToggleDroneByzantine,
    onActivityPhaseSync: (phase: SwarmActivityPhaseId) => setActivityPhase(phase),
    onAutoCycleSync: (enabled: boolean) => setAutoCycle(enabled),
    onTourStateSync: (active: boolean, stopIndex: number, stopId: SwarmTourStopId) => {
      startTransition(() => {
        setTourActive(active);
        setTourStopIndex(stopIndex);
        setTourStopId(stopId);
      });
    },
  };

  const handleSelectActivityPhase = (phase: SwarmActivityPhaseId) => {
    startTransition(() => {
      setActivityPhase(phase);
      setAutoCycle(false);
    });
    directorRef.current?.setPhase(phase, true);
    audioRef.current?.triggerPhaseCue(phase);
    syncSceneRef.current?.();
  };

  const handleToggleAutoCycle = () => {
    setAutoCycle((prev) => {
      const next = !prev;
      directorRef.current?.setAutoCycle(next);
      return next;
    });
  };

  const handleToggleSound = () => {
    const engine = audioRef.current;
    if (!engine) return;
    const nextEnabled = engine.toggle();
    setSoundEnabled(nextEnabled);
  };

  const handleCameraPresetClick = (preset: CameraPreset) => {
    tourActionsRef.current?.cancel();
    onCameraPresetChange(preset);
  };

  useEffect(() => {
    audioRef.current?.setPaused(Boolean(externalPaused));
  }, [externalPaused]);

  const liveConfigRef = useRef({
    drones,
    formation,
    jamming,
    safetyRadiusM,
    uwbRangeM,
    liveMotion,
    showUwbLinks,
    showLidarAndWind,
    vioCutawayActive,
    atmospherePreset,
    cameraPreset,
    selectedDroneIdx,
  });
  liveConfigRef.current = {
    drones,
    formation,
    jamming,
    safetyRadiusM,
    uwbRangeM,
    liveMotion,
    showUwbLinks,
    showLidarAndWind,
    vioCutawayActive,
    atmospherePreset,
    cameraPreset,
    selectedDroneIdx,
  };

  const presetChangedRef = useRef(true);
  const syncSceneRef = useRef<(() => void) | null>(null);
  const zoomCameraRef = useRef<((scaleFactor: number) => void) | null>(null);

  useEffect(() => {
    tourActionsRef.current?.cancel();
    presetChangedRef.current = true;
  }, [cameraPreset, cameraResetSignal]);

  useEffect(() => {
    syncSceneRef.current?.();
  }, [
    drones,
    formation,
    jamming,
    safetyRadiusM,
    uwbRangeM,
    showUwbLinks,
    showLidarAndWind,
    vioCutawayActive,
    atmospherePreset,
    selectedDroneIdx,
  ]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#668fa8', 0.0025);
    scene.fog = fog;

    const initW = Math.max(320, container.clientWidth);
    const initH = Math.max(320, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(44, initW / initH, 0.5, 920);
    camera.position.set(92, 68, 108);

    let cachedLeft = 0;
    let cachedTop = 0;
    let cachedW = initW;
    let cachedH = initH;

    let runtime: StudioStageRuntime;
    try {
      runtime = new StudioStageRuntime({
        container,
        scene,
        camera,
        hasRaycast: true,
        preserveDrawingBuffer: false,
        swiftshaderMinFrameIntervalMs: 130,
        swiftshaderMaxDpr: 1.0,
        enablePostBloomOnHighGpu: false,
        onResize: (w, h) => {
          cachedW = w;
          cachedH = h;
          const r = container.getBoundingClientRect();
          cachedLeft = r.left;
          cachedTop = r.top;
        },
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const renderer = runtime.renderer;
    const gl = renderer.getContext();
    if (!gl) {
      runtime.dispose();
      setWebglFailed(true);
      return;
    }

    setWebglFailed(false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.replaceChildren(renderer.domElement);
    const initRect = container.getBoundingClientRect();
    cachedLeft = initRect.left;
    cachedTop = initRect.top;

    const reg = runtime.registry;
    const shadowRes = Math.min(1024, runtime.tierProfile.shadowMapSize);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    // Rule 12 Anti-Scroll-Trap: disable OrbitControls bare wheel capture so page scrolls natively!
    controls.enableZoom = false;
    controls.maxPolarAngle = Math.PI * 0.482;
    controls.minDistance = 12;
    controls.maxDistance = 240;
    controls.target.set(4, 28, -2);
    controls.update();

    let cancelTourIfActive = () => {};

    const applyCameraZoom = (scaleFactor: number) => {
      cancelTourIfActive();
      presetChangedRef.current = false;
      const offset = camera.position.clone().sub(controls.target);
      const nextDist = THREE.MathUtils.clamp(
        offset.length() * scaleFactor,
        controls.minDistance,
        controls.maxDistance,
      );
      offset.setLength(nextDist);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    };
    zoomCameraRef.current = applyCameraZoom;

    const handleCanvasWheel = (ev: WheelEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) {
        ev.preventDefault();
        applyCameraZoom(ev.deltaY > 0 ? 1.12 : 0.89);
      }
    };
    renderer.domElement.addEventListener('wheel', handleCanvasWheel, { passive: false });

    let isOrbitDragging = false;
    const handleControlsStart = () => {
      cancelTourIfActive();
      presetChangedRef.current = false;
      isOrbitDragging = true;
    };
    const handleControlsEnd = () => {
      isOrbitDragging = false;
    };
    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('end', handleControlsEnd);

    // -----------------------------------------------------------------------
    // 1. PMREM Environment IBL + Atmospheric Sky + Zero-PointLight Lighting Rig
    // -----------------------------------------------------------------------
    const pmrem = new SkyDiurnalPMREM(renderer, 'winter');
    reg.track(pmrem);

    const sunLight = new THREE.DirectionalLight('#d4ecff', 2.35);
    sunLight.position.set(130, 74, -95);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 360;
    sunLight.shadow.camera.left = -115;
    sunLight.shadow.camera.right = 115;
    sunLight.shadow.camera.top = 115;
    sunLight.shadow.camera.bottom = -115;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const moonLight = new THREE.DirectionalLight('#9ac4e8', 0.35);
    moonLight.position.set(-90, 96, 110);
    scene.add(moonLight);

    const hemiLight = new THREE.HemisphereLight('#79a7c7', '#25332d', 0.88);
    scene.add(hemiLight);

    // Shader #1: AtmosphericSkyGLSL
    const skyGeo = reg.track(new THREE.SphereGeometry(460, 24, 14));
    const skyMat = reg.track(createAtmosphericSkyMaterial());
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.name = 'alpine-sky-dome';
    scene.add(skyMesh);

    // -----------------------------------------------------------------------
    // 2. Six Procedural PBR Material Stacks (>= 23 Unique Textures, Rule 2 Capped)
    // -----------------------------------------------------------------------
    const normCap = new THREE.Vector2(0.24, 0.24);
    const carbonPbr = createForgedCarbonPbr({ size: 256, normalStrength: 0.52, registry: reg });
    const obsidianPbr = createBrushedMetalPbr({
      preset: 'anodized-obsidian',
      size: 256,
      normalStrength: 0.54,
      registry: reg,
    });
    const titaniumPbr = createBrushedMetalPbr({
      preset: 'brushed-titanium',
      size: 256,
      normalStrength: 0.5,
      registry: reg,
    });
    const concretePbr = createArchitecturalConcretePbr({
      size: 256,
      normalStrength: 0.58,
      registry: reg,
    });
    const pcbPbr = createCopperPcbPbr({
      solderMask: 'emerald',
      size: 256,
      normalStrength: 0.56,
      registry: reg,
    });
    const outcropPbr = createTerrainHeightSplatPbr({
      biome: 'alpine-fjord',
      size: 256,
      normalStrength: 0.6,
      registry: reg,
    });

    const uavCarbonMat = reg.track(
      new THREE.MeshStandardMaterial({
        map: carbonPbr.map,
        normalMap: carbonPbr.normalMap,
        normalScale: normCap,
        roughnessMap: carbonPbr.roughnessMap,
        metalnessMap: carbonPbr.metalnessMap,
        color: 0xd9e4ec,
        metalness: 0.62,
        roughness: 0.34,
      }),
    );

    const propMats = {
      obsidianMetal: reg.track(
        new THREE.MeshStandardMaterial({
          map: obsidianPbr.map,
          normalMap: obsidianPbr.normalMap,
          normalScale: normCap,
          roughnessMap: obsidianPbr.roughnessMap,
          metalnessMap: obsidianPbr.metalnessMap,
          color: 0x5c6e5c,
          metalness: 0.56,
          roughness: 0.42,
        }),
      ),
      brushedTitanium: reg.track(
        new THREE.MeshStandardMaterial({
          map: titaniumPbr.map,
          normalMap: titaniumPbr.normalMap,
          normalScale: normCap,
          roughnessMap: titaniumPbr.roughnessMap,
          metalnessMap: titaniumPbr.metalnessMap,
          color: 0xcbd5df,
          metalness: 0.78,
          roughness: 0.28,
        }),
      ),
      concrete: reg.track(
        new THREE.MeshStandardMaterial({
          map: concretePbr.map,
          normalMap: concretePbr.normalMap,
          normalScale: normCap,
          roughnessMap: concretePbr.roughnessMap,
          color: 0xaab4b8,
          metalness: 0.05,
          roughness: 0.84,
        }),
      ),
      pcbEmitter: reg.track(
        new THREE.MeshStandardMaterial({
          map: pcbPbr.map,
          normalMap: pcbPbr.normalMap,
          normalScale: normCap,
          roughnessMap: pcbPbr.roughnessMap,
          metalnessMap: pcbPbr.metalnessMap,
          emissiveMap: pcbPbr.emissiveMap,
          emissive: new THREE.Color(0x34d399),
          emissiveIntensity: 0.9,
          metalness: 0.55,
          roughness: 0.34,
        }),
      ),
      tireRubber: reg.track(
        new THREE.MeshStandardMaterial({
          color: 0x1a1f1e,
          roughness: 0.88,
          metalness: 0.08,
        }),
      ),
      darkGlass: reg.track(
        new THREE.MeshStandardMaterial({
          color: 0x0f2533,
          roughness: 0.14,
          metalness: 0.86,
        }),
      ),
      crimsonEmissive: reg.track(
        new THREE.MeshStandardMaterial({
          color: COLOR_CRIMSON,
          emissive: new THREE.Color(COLOR_CRIMSON),
          emissiveIntensity: 1.6,
          roughness: 0.25,
        }),
      ),
      cyanEmissive: reg.track(
        new THREE.MeshStandardMaterial({
          color: COLOR_ICE_CYAN,
          emissive: new THREE.Color(COLOR_ICE_CYAN),
          emissiveIntensity: 1.45,
          roughness: 0.25,
        }),
      ),
      amberEmissive: reg.track(
        new THREE.MeshStandardMaterial({
          color: COLOR_GOLD,
          emissive: new THREE.Color(COLOR_GOLD),
          emissiveIntensity: 1.35,
          roughness: 0.3,
        }),
      ),
      shadowDiscMat: reg.track(
        new THREE.MeshBasicMaterial({
          color: 0x050807,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        }),
      ),
    };

    // -----------------------------------------------------------------------
    // 3. 112x112 Alpine SAR Canyon Terrain + Baked 512x512 DataTexture + Glacial River
    // -----------------------------------------------------------------------
    const bakedTerrainTex = reg.track(bakeAlpineTerrainDataTexture(512));
    const terrainGeo = reg.track(buildAlpineCanyonTerrainGeometry(112));
    // Shader #2: TerrainSplatFogGLSL
    const terrainMat = reg.track(createTerrainSplatFogMaterial(bakedTerrainTex));
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.name = 'alpine-canyon-terrain';
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    // Shader #3: AlpineGlacialWaterGLSL (Analytic partial derivatives — Rule 10.2)
    const riverGeo = reg.track(buildAlpineRiverGeometry(CANYON_WATER_Y));
    const riverMat = reg.track(createAlpineGlacialWaterMaterial());
    const riverMesh = new THREE.Mesh(riverGeo, riverMat);
    riverMesh.name = 'alpine-glacial-river';
    scene.add(riverMesh);

    // Sculpted snow-dusted Alpine gneiss boulders anchored deep into river-terrace benches (Rule 4: zero floating black ovals!)
    const boulderGeo = reg.track(buildSculptedAlpineBoulderGeometry());
    const boulderMat = reg.track(
      new THREE.MeshStandardMaterial({
        map: concretePbr.map,
        normalMap: outcropPbr.normalMap,
        normalScale: normCap,
        roughnessMap: outcropPbr.roughnessMap,
        color: 0xbac7d2,
        emissive: new THREE.Color(0x182530),
        emissiveIntensity: 0.22,
        roughness: 0.78,
        metalness: 0.06,
      }),
    );
    const boulderCount = 14;
    const boulderInstanced = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
    boulderInstanced.receiveShadow = true;
    boulderInstanced.castShadow = true;
    const tmpMat = new THREE.Matrix4();
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();
    const tmpEuler = new THREE.Euler();

    for (let i = 0; i < boulderCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const bz = -92 + i * 14.2;
      const riverX = sampleCanyonRiverCenterX(bz);
      // Place along gentler valley-floor benches near river banks (17..26m from center) so bases never overhang cliffs
      const bx = riverX + side * (17.5 + ((i * 11) % 9));
      const by = sampleAlpineCanyonHeight(bx, bz);
      tmpPos.set(bx, by - 0.92, bz);
      tmpEuler.set(((i % 3) - 1) * 0.08, (i * 2.3) % 6.28, ((i % 5) - 2) * 0.06);
      tmpQuat.setFromEuler(tmpEuler);
      const sx = 0.88 + ((i * 19) % 8) * 0.11;
      const sy = 0.58 + ((i * 13) % 6) * 0.08;
      const sz = 0.88 + ((i * 29) % 8) * 0.10;
      tmpScale.set(sx, sy, sz);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      boulderInstanced.setMatrixAt(i, tmpMat);
    }
    boulderInstanced.instanceMatrix.needsUpdate = true;
    scene.add(boulderInstanced);

    // Multi-tier draped Norway/Alpine spruces + grounded dark bark trunks (Rule 8: zero octagonal blobs on green sticks!)
    const trunkGeo = reg.track(buildSpruceTrunkGeometry());
    const trunkMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0x3d2e22,
        roughness: 0.92,
        metalness: 0.02,
      }),
    );
    const coniferGeo = reg.track(buildMultiTierConiferGeometry());
    const coniferMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.04,
      }),
    );
    const coniferCount = 44;
    const trunkInstanced = new THREE.InstancedMesh(trunkGeo, trunkMat, coniferCount);
    const coniferInstanced = new THREE.InstancedMesh(coniferGeo, coniferMat, coniferCount);
    coniferInstanced.castShadow = true;
    coniferInstanced.receiveShadow = true;
    const treeColor = new THREE.Color();
    const groveCenters: ReadonlyArray<readonly [number, number]> = [
      [-28, -56],
      [34, -44],
      [-34, -10],
      [40, 26],
      [-24, 24],
      [30, 62],
    ];
    for (let i = 0; i < coniferCount; i++) {
      const grove = groveCenters[i % groveCenters.length];
      const angle = (i * 2.39996) % (Math.PI * 2);
      const rad = 4.5 + ((i * 7) % 15);
      const tx = Math.max(-118, Math.min(118, grove[0] + Math.cos(angle) * rad));
      const tz = Math.max(-118, Math.min(118, grove[1] + Math.sin(angle) * rad));
      const riverX = sampleCanyonRiverCenterX(tz);
      const safeX = Math.abs(tx - riverX) < 18 ? tx + (tx >= riverX ? 14 : -14) : tx;
      const dPad = Math.hypot(safeX + 56, tz - 48);
      const finalX = dPad < 21 ? safeX + 26 : safeX;
      const finalY = sampleAlpineCanyonHeight(finalX, tz);
      tmpPos.set(finalX, finalY - 0.55, tz);
      tmpEuler.set(0, (i * 1.71) % 6.28, 0);
      tmpQuat.setFromEuler(tmpEuler);
      const s = 0.82 + ((i * 17) % 10) * 0.065;
      tmpScale.set(s, s * (0.96 + ((i * 11) % 5) * 0.08), s);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      trunkInstanced.setMatrixAt(i, tmpMat);
      coniferInstanced.setMatrixAt(i, tmpMat);
      // Deep boreal spruce needle green with subtle frost-dusted variation
      treeColor.setHSL(0.41 + ((i % 7) - 3) * 0.01, 0.36, 0.22 + (i % 5) * 0.028);
      coniferInstanced.setColorAt(i, treeColor);
    }
    trunkInstanced.instanceMatrix.needsUpdate = true;
    coniferInstanced.instanceMatrix.needsUpdate = true;
    if (coniferInstanced.instanceColor) coniferInstanced.instanceColor.needsUpdate = true;
    scene.add(trunkInstanced);
    scene.add(coniferInstanced);

    // -----------------------------------------------------------------------
    // 4. Sculpted Forward Radar Outpost, 4 UWB Ground Anchors & 8x8 Mobile EW Truck
    // -----------------------------------------------------------------------
    const outpostBuilt = buildForwardRadarOutpostGroup(propMats);
    const outpostY = sampleAlpineCanyonHeight(-56, 48);
    outpostBuilt.group.position.set(-56, outpostY, 48);
    scene.add(outpostBuilt.group);

    const anchorTowers = buildUwbAnchorTowersGroup(UWB_GROUND_ANCHORS, propMats);
    scene.add(anchorTowers);

    const truckBuilt = buildMobileEwJammerTruckGroup(propMats);
    scene.add(truckBuilt.group);

    // Wave 21B Context-Authentic Non-Human Actors: Autonomous Mobile Swarm-Carrier Hive Pod,
    // Rotating Phased-Array Anti-Jam UWB Radar Dish, Tracked Alpine Relay Rover (UGV) & 3 Hero SAR UAVs
    const livingActors = buildLivingSwarmActorsRig(reg, propMats);
    scene.add(livingActors.rootGroup);
    const activityDirector = new SwarmActivityDirector('swarm_launch', true, {
      padDeckY: livingActors.gcsDeckWorldY,
      sarTargetGroundY: livingActors.sarTargetGroundY,
    });
    directorRef.current = activityDirector;

    // Wave 19E Opt-in Procedural Web Audio Foley (strictly muted, zero AudioContext until user click)
    const audioFoley = new SwarmAudioFoleyEngine({ autoAttachLifecycle: true });
    audioRef.current = audioFoley;

    // Wave 19E 4-Stop Guided Cinematic Camera Tour (C2 smoothstep spherical + target glides)
    const guidedTour = new SwarmGuidedTourController({
      gcsDeckWorldY: livingActors.gcsDeckWorldY,
      sarTargetGroundY: livingActors.sarTargetGroundY,
    });

    const syncTourStopToScene = (stop: ReturnType<SwarmGuidedTourController['getCurrentStop']>) => {
      presetChangedRef.current = false;
      activityDirector.setPhase(stop.linkedPhase, true);
      callbacksRef.current.onAutoCycleSync(false);
      callbacksRef.current.onActivityPhaseSync(stop.linkedPhase);
      callbacksRef.current.onTourStateSync(true, stop.index, stop.id);
      audioFoley.triggerTourCue(stop.index);
      runtime.requestImmediateFrame();
    };

    cancelTourIfActive = () => {
      if (!guidedTour.isActive()) return;
      guidedTour.cancel();
      const cur = guidedTour.getCurrentStop();
      callbacksRef.current.onTourStateSync(false, cur.index, cur.id);
    };

    const captureCamPos = (): TourVec3 => [
      camera.position.x,
      camera.position.y,
      camera.position.z,
    ];
    const captureCamTarget = (): TourVec3 => [
      controls.target.x,
      controls.target.y,
      controls.target.z,
    ];

    tourActionsRef.current = {
      toggle: () => {
        if (guidedTour.isActive()) {
          cancelTourIfActive();
          return;
        }
        const stop = guidedTour.start(captureCamPos(), captureCamTarget(), 0);
        syncTourStopToScene(stop);
      },
      next: () => {
        const stop = guidedTour.isActive()
          ? guidedTour.nextStop(captureCamPos(), captureCamTarget())
          : guidedTour.start(captureCamPos(), captureCamTarget(), 0);
        syncTourStopToScene(stop);
      },
      prev: () => {
        const stop = guidedTour.isActive()
          ? guidedTour.prevStop(captureCamPos(), captureCamTarget())
          : guidedTour.start(captureCamPos(), captureCamTarget(), 3);
        syncTourStopToScene(stop);
      },
      cancel: cancelTourIfActive,
    };

    // Frame CANYON_HERO overlook cleanly past foreground Autonomous Swarm Hive Pod, Anti-Jam Radar & UGV Rover into Alpine Canyon
    const heroCamY = livingActors.gcsDeckWorldY + 8.0;
    camera.position.set(88.5, heroCamY, 95.5);
    controls.target.set(14.0, 27.0, 2.0);
    controls.update();

    // Initial Living World draw so Hive-AESA radar CanvasTexture and autonomous hardware actors are live on frame 0
    livingActors.update(activityDirector.getCurrentFrame(), 0, 1.0);

    // Shader #4: VolumetricFieldGLSL:fresnel-barrier (Fresnel Hex RF Jamming Dome)
    const jamDomeGeo = reg.track(new THREE.SphereGeometry(1.0, 32, 22));
    const jamDomeMat = reg.track(
      createVolumetricFieldMaterial({
        mode: 'fresnel-barrier',
        primaryColorHex: '#f43f5e',
        accentColorHex: '#fbbf24',
        opacity: 0.62,
        additive: false,
      }),
    );
    const jamDomeMesh = new THREE.Mesh(jamDomeGeo, jamDomeMat);
    jamDomeMesh.name = 'ew-jammer-rf-dome';
    scene.add(jamDomeMesh);

    // -----------------------------------------------------------------------
    // 5. Wind-Shear Streamline Ribbons, LiDAR Cones & GPS-Denied VIO Cutaway
    // -----------------------------------------------------------------------
    // Shader #5: WindShearLidarGLSL (wind-shear mode + lidar-cone mode)
    const windMat = reg.track(createWindShearLidarMaterial('wind-shear', '#38bdf8', '#a7f3d0', 0.42));
    const windGroup = new THREE.Group();
    windGroup.name = 'alpine-wind-shear-ribbons';
    const windTracks: THREE.Vector3[][] = [
      [
        new THREE.Vector3(-42, 34, -95),
        new THREE.Vector3(-18, 40, -32),
        new THREE.Vector3(6, 44, 24),
        new THREE.Vector3(-12, 38, 92),
      ],
      [
        new THREE.Vector3(38, 46, -90),
        new THREE.Vector3(24, 52, -25),
        new THREE.Vector3(44, 48, 35),
        new THREE.Vector3(26, 44, 96),
      ],
      [
        new THREE.Vector3(-8, 26, -88),
        new THREE.Vector3(-22, 30, -18),
        new THREE.Vector3(-6, 33, 42),
        new THREE.Vector3(14, 29, 94),
      ],
    ];
    for (const pts of windTracks) {
      const rGeo = reg.track(buildWindShearRibbonGeometry(pts, 1.8, 34));
      windGroup.add(new THREE.Mesh(rGeo, windMat));
    }
    scene.add(windGroup);

    // Merged single-pass instanced additive LiDAR sweep cones (< 5ms SW, 1 draw call!)
    const lidarMat = reg.track(createWindShearLidarMaterial('lidar-cone', '#34d399', '#38bdf8', 0.36));
    const lidarConeGeo = reg.track(new THREE.ConeGeometry(5.4, 17.0, 16, 1, true));
    lidarConeGeo.translate(0, -8.5, 0);
    const maxLidarCones = 6;
    const lidarInstanced = new THREE.InstancedMesh(lidarConeGeo, lidarMat, maxLidarCones);
    lidarInstanced.name = 'uav-lidar-cones-instanced';
    lidarInstanced.frustumCulled = false;
    scene.add(lidarInstanced);

    // Shader #6: VioFailoverCutawayGLSL (GPS-Denied VIO optical-flow cutaway dome around leader/selected UAV)
    const vioDomeGeo = reg.track(new THREE.SphereGeometry(7.2, 28, 18));
    const vioDomeMat = reg.track(createVioFailoverCutawayMaterial());
    const vioDomeMesh = new THREE.Mesh(vioDomeGeo, vioDomeMat);
    vioDomeMesh.name = 'gps-denied-vio-cutaway';
    scene.add(vioDomeMesh);

    // -----------------------------------------------------------------------
    // 6. SwiftShader-Locked 4-DrawCall Swarm Architecture (Section 0.2 & 3.5)
    //    Draw 1: Sculpted Carbon Tiltrotor UAV Bodies (InstancedMesh)
    //    Draw 2: 4*N Spinning Rotor Discs (InstancedMesh)
    //    Draw 3: N State LED Nav Strobes + Halos (InstancedMesh)
    //    Draw 4: Pre-allocated LineSegments (200+ UWB Mesh + ORCA + Drop Lines)
    // -----------------------------------------------------------------------
    const uavBodyGeo = reg.track(buildSculptedTiltrotorUavGeometry());
    const uavBodyInstanced = new THREE.InstancedMesh(uavBodyGeo, uavCarbonMat, MAX_DRONES);
    uavBodyInstanced.name = 'uav-fleet-bodies';
    uavBodyInstanced.castShadow = true;
    uavBodyInstanced.receiveShadow = true;
    uavBodyInstanced.frustumCulled = false;
    scene.add(uavBodyInstanced);

    const rotorGeo = reg.track(buildBlurredRotorDiscGeometry());
    const rotorMat = reg.track(
      new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      }),
    );
    const rotorInstanced = new THREE.InstancedMesh(rotorGeo, rotorMat, MAX_ROTORS);
    rotorInstanced.name = 'uav-fleet-rotors';
    rotorInstanced.frustumCulled = false;
    scene.add(rotorInstanced);

    const strobeGeo = reg.track(buildNavStrobeHaloGeometry());
    const strobeMat = reg.track(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    const strobeInstanced = new THREE.InstancedMesh(strobeGeo, strobeMat, MAX_DRONES);
    strobeInstanced.name = 'uav-fleet-strobes';
    strobeInstanced.frustumCulled = false;
    scene.add(strobeInstanced);

    const linePositions = new Float32Array(MAX_LINE_SEGMENTS * 2 * 3);
    const lineColors = new Float32Array(MAX_LINE_SEGMENTS * 2 * 3);
    const swarmLinesGeo = reg.track(new THREE.BufferGeometry());
    swarmLinesGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    swarmLinesGeo.setAttribute('color', new THREE.BufferAttribute(lineColors, 3));
    const swarmLinesMat = reg.track(
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.56,
      }),
    );
    const swarmLines = new THREE.LineSegments(swarmLinesGeo, swarmLinesMat);
    swarmLines.name = 'uwb-mesh-and-orca-lines';
    swarmLines.frustumCulled = false;
    scene.add(swarmLines);

    // -----------------------------------------------------------------------
    // 7. Mutable Live Kinematic Buffers & Zero-Allocation Scratch Pool
    // -----------------------------------------------------------------------
    let activeDroneCount = liveConfigRef.current.drones.length;
    const livePos: Tuple3[] = Array.from({ length: MAX_DRONES }, () => [0, 38, 0]);
    const liveVel: Tuple3[] = Array.from({ length: MAX_DRONES }, () => [0, 0, 2]);
    const quarantinedFlags: boolean[] = Array(MAX_DRONES).fill(false);
    let leaderIndex = 0;

    let lastAppliedAtmosphere: AlpineAtmospherePreset | null = null;
    let currentAtmo = evaluateAlpineTacticalAtmosphere(liveConfigRef.current.atmospherePreset);
    let hoveredAnchorId: string | null = null;
    const calloutManager = new HoverCalloutManager();
    let calloutAnchors: CalloutAnchor[] = [];

    // Pre-allocated scratch objects (ZERO new THREE.* in onFrame!)
    const scratchDronePos = new THREE.Vector3();
    const scratchRotorPos = new THREE.Vector3();
    const scratchRotorOffset = new THREE.Vector3();
    const scratchDroneQuat = new THREE.Quaternion();
    const scratchRotorQuat = new THREE.Quaternion();
    const scratchRotorSpin = new THREE.Quaternion();
    const scratchDroneEuler = new THREE.Euler();
    const scratchScale = new THREE.Vector3(1.42, 1.42, 1.42);
    const scratchRotorScale = new THREE.Vector3(1.42, 1.42, 1.42);
    const scratchStrobeScale = new THREE.Vector3(1.42, 1.42, 1.42);
    const scratchMat = new THREE.Matrix4();
    const scratchColor = new THREE.Color();
    const scratchDesiredPos = new THREE.Vector3();
    const scratchDesiredTarget = new THREE.Vector3();
    const scratchCentroid = new THREE.Vector3(6, 38, 0);
    const scratchNdc = new THREE.Vector2();
    const scratchRaycaster = new THREE.Raycaster();
    const scratchRadarFeedPos = new THREE.Vector3();
    const scratchRoverOpticsPos = new THREE.Vector3();
    const externalTargetsScratch = {
      jammerWorldPos: [12, 36, 4] as [number, number, number],
      jammerEnabled: true,
      swarmCentroidWorldPos: [6, 38, 0] as [number, number, number],
    };
    const yAxis = new THREE.Vector3(0, 1, 0);

    let lastTruckX = Number.NaN;
    let lastTruckZ = Number.NaN;

    const syncStateToScene = () => {
      const cfg = liveConfigRef.current;
      const prevCount = activeDroneCount;
      activeDroneCount = Math.min(MAX_DRONES, cfg.drones.length);

      for (let i = 0; i < activeDroneCount; i++) {
        const d = cfg.drones[i];
        // Re-seed positions if count changed or newly activated
        if (prevCount !== activeDroneCount || (livePos[i][0] === 0 && livePos[i][2] === 0)) {
          livePos[i][0] = d.position.x;
          livePos[i][1] = d.position.y;
          livePos[i][2] = d.position.z;
          liveVel[i][0] = d.velocity.x;
          liveVel[i][1] = d.velocity.y;
          liveVel[i][2] = d.velocity.z;
        }
        quarantinedFlags[i] = d.role === 'QUARANTINED';
      }
      leaderIndex = Math.max(
        0,
        cfg.drones.findIndex((d) => d.role === 'LEADER'),
      );

      uavBodyInstanced.count = activeDroneCount;
      rotorInstanced.count = activeDroneCount * 4;
      strobeInstanced.count = activeDroneCount;

      // Ground 8x8 Mobile EW Jammer Truck flush on exact alpine terrain height
      const jx = Math.max(-110, Math.min(110, cfg.jamming.center.x));
      const jz = Math.max(-110, Math.min(110, cfg.jamming.center.z));
      const truckGroundY = Math.max(CANYON_WATER_Y + 0.35, sampleAlpineCanyonHeight(jx, jz));
      truckBuilt.group.position.set(jx, truckGroundY, jz);

      // Update TerrainSplatFogGLSL RF ground footprint uniforms
      (terrainMat.uniforms.uJamCenter.value as THREE.Vector3).set(
        cfg.jamming.center.x,
        cfg.jamming.center.y,
        cfg.jamming.center.z,
      );
      terrainMat.uniforms.uJamRadius.value = cfg.jamming.radius_m;
      terrainMat.uniforms.uJamEnabled.value = cfg.jamming.enabled ? 1.0 : 0.0;

      // Apply atmosphere / diurnal PMREM only when preset changes (Rule 10.3 dirty-check!)
      if (lastAppliedAtmosphere !== cfg.atmospherePreset) {
        lastAppliedAtmosphere = cfg.atmospherePreset;
        currentAtmo = evaluateAlpineTacticalAtmosphere(cfg.atmospherePreset);
        pmrem.applyToScene(scene, renderer, currentAtmo.hours, 'winter', {
          sunLight,
          moonLight,
          hemiLight,
          fog,
          sunDistance: 170,
        });
        // Override colors with crisp Nordic/Alpine atmosphere state (zero pink-orange sunset bias)
        sunLight.color.set(currentAtmo.sunColorHex);
        sunLight.intensity = currentAtmo.sunIntensity;
        sunLight.position.set(
          currentAtmo.sunDirection[0] * 170,
          Math.max(16, currentAtmo.sunDirection[1] * 170),
          currentAtmo.sunDirection[2] * 170,
        );
        moonLight.color.set(currentAtmo.moonColorHex);
        moonLight.intensity = currentAtmo.moonIntensity;
        hemiLight.color.set(currentAtmo.ambientSkyHex);
        hemiLight.groundColor.set(currentAtmo.ambientGroundHex);
        hemiLight.intensity = currentAtmo.hemiIntensity;
        fog.color.set(currentAtmo.fogColorHex);
        fog.density = currentAtmo.fogDensity;
        scene.environmentIntensity = currentAtmo.envIntensity;
        renderer.toneMappingExposure = currentAtmo.exposure;

        (terrainMat.uniforms.uSunDirection.value as THREE.Vector3).set(
          currentAtmo.sunDirection[0],
          currentAtmo.sunDirection[1],
          currentAtmo.sunDirection[2],
        );
        (terrainMat.uniforms.uSunColor.value as THREE.Color).set(currentAtmo.sunColorHex);
        (terrainMat.uniforms.uAmbientSky.value as THREE.Color).set(currentAtmo.ambientSkyHex);
        (terrainMat.uniforms.uAmbientGround.value as THREE.Color).set(currentAtmo.ambientGroundHex);
        (terrainMat.uniforms.uHorizonColor.value as THREE.Color).set(currentAtmo.horizonColorHex);
        terrainMat.uniforms.uNightFactor.value = currentAtmo.nightFactor;

        (riverMat.uniforms.uSunDirection.value as THREE.Vector3).set(
          currentAtmo.sunDirection[0],
          currentAtmo.sunDirection[1],
          currentAtmo.sunDirection[2],
        );
        (riverMat.uniforms.uSunColor.value as THREE.Color).set(currentAtmo.sunColorHex);
        (riverMat.uniforms.uHorizonColor.value as THREE.Color).set(currentAtmo.horizonColorHex);
        (riverMat.uniforms.uZenithColor.value as THREE.Color).set(currentAtmo.zenithColorHex);
        (riverMat.uniforms.uWaterDeep.value as THREE.Color).set(currentAtmo.waterDeepHex);
        (riverMat.uniforms.uWaterShallow.value as THREE.Color).set(currentAtmo.waterShallowHex);

        lastTruckX = jx;
        lastTruckZ = jz;
        runtime.invalidateShadows();
      } else if (Math.abs(jx - lastTruckX) > 0.25 || Math.abs(jz - lastTruckZ) > 0.25) {
        lastTruckX = jx;
        lastTruckZ = jz;
        runtime.invalidateShadows();
      }

      // Refresh dynamic 3D callout anchors (Field-Hardening Rule 7.2)
      const anchors: CalloutAnchor[] = [
        {
          id: 'ew-truck',
          worldPos: [jx, truckGroundY + 11.2, jz],
          title: 'EW-JAMMER 8x8',
          subtitle: cfg.jamming.enabled
            ? `${cfg.jamming.power_dbm.toFixed(0)} dBm · R=${cfg.jamming.radius_m.toFixed(0)}m (${jx.toFixed(0)}, ${jz.toFixed(0)})`
            : `STANDBY · (${jx.toFixed(0)}, ${jz.toFixed(0)})`,
          badge: cfg.jamming.enabled ? 'RF ACTIVE' : 'CLEAR',
          widthPx: 210,
          heightPx: 50,
        },
        {
          id: 'radar-outpost',
          worldPos: [-56, outpostY + 15.5, 48],
          title: 'ALPINE C2 OUTPOST',
          subtitle: `${cfg.drones.length} UAVs · ORCA ${cfg.safetyRadiusM.toFixed(1)}m · ${cfg.formation.toUpperCase()}`,
          badge: 'UWB BASE',
          widthPx: 215,
          heightPx: 50,
        },
        {
          id: 'gcs-hive-pod',
          worldPos: [
            livingActors.gcsWorldAnchor[0],
            livingActors.gcsWorldAnchor[1] + 2.4,
            livingActors.gcsWorldAnchor[2],
          ],
          title: 'HIVE-01 // SWARM LAUNCHER & AESA',
          subtitle: `4-BAY HIVE + ANTI-JAM RADAR · ${activityDirector.getPhase().replace(/_/g, ' ').toUpperCase()}`,
          badge: 'AUTONOMOUS',
          widthPx: 238,
          heightPx: 50,
        },
        {
          id: 'ugv-relay-rover',
          worldPos: [
            livingActors.gcsWorldAnchor[0] + 2.5,
            livingActors.gcsDeckWorldY + 3.2,
            livingActors.gcsWorldAnchor[2] + 4.5,
          ],
          title: 'UGV-01 // ALPINE RELAY ROVER',
          subtitle: 'TRACKED LIDAR DESIGNATOR · RIDGE PATROL SYNC',
          badge: 'UGV SYNC',
          widthPx: 236,
          heightPx: 50,
        },
      ];
      const focusIdx = cfg.selectedDroneIdx ?? leaderIndex;
      const focusDrone = cfg.drones[focusIdx];
      if (focusDrone) {
        anchors.push({
          id: `uav-${focusIdx}`,
          worldPos: [livePos[focusIdx][0], livePos[focusIdx][1] + 4.5, livePos[focusIdx][2]],
          title: `${focusDrone.id} // ${focusDrone.role}`,
          subtitle:
            focusDrone.role === 'QUARANTINED'
              ? `BYZANTINE ISOLATED · ORCA 1.00 · Res ${focusDrone.uwb_residual_m.toFixed(2)}m`
              : `${focusDrone.nav_mode.replace(/_/g, ' ')} · UWB ${focusDrone.uwb_rmse_cm.toFixed(1)}cm · Bat ${focusDrone.battery_pct.toFixed(0)}%`,
          badge: focusDrone.role === 'QUARANTINED' ? 'BFT BLOCK' : focusDrone.is_jammed ? 'VIO/UWB' : 'LOCKED',
          widthPx: 238,
          heightPx: 50,
        });
      }
      calloutAnchors = anchors;
      runtime.requestImmediateFrame();
    };
    syncSceneRef.current = syncStateToScene;
    syncStateToScene();

    // -----------------------------------------------------------------------
    // 8. Throttled (>= 50ms) 3D Pointer Picking & Click-to-Mutate
    // -----------------------------------------------------------------------
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverRayMs = 0;

    const getNdcFromPointer = (ev: PointerEvent): boolean => {
      if (cachedW <= 0 || cachedH <= 0) return false;
      scratchNdc.x = ((ev.clientX - cachedLeft) / cachedW) * 2 - 1;
      scratchNdc.y = -((ev.clientY - cachedTop) / cachedH) * 2 + 1;
      return true;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      const r = container.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        cachedLeft = r.left;
        cachedTop = r.top;
        cachedW = r.width;
        cachedH = r.height;
      }
      pointerDownX = ev.clientX;
      pointerDownY = ev.clientY;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      if (isOrbitDragging) return;
      const now = performance.now();
      if (now - lastHoverRayMs < 50) return;
      lastHoverRayMs = now;

      if (!getNdcFromPointer(ev)) return;
      scratchRaycaster.setFromCamera(scratchNdc, camera);
      let nextHovered: string | null = null;
      const uavHits = scratchRaycaster.intersectObject(uavBodyInstanced, false);
      if (uavHits.length > 0 && uavHits[0].instanceId !== undefined) {
        nextHovered = `uav-${uavHits[0].instanceId}`;
      } else if (scratchRaycaster.intersectObject(livingActors.relayRoverGroup, true).length > 0) {
        nextHovered = 'ugv-relay-rover';
      } else if (scratchRaycaster.intersectObject(livingActors.gcsPadGroup, true).length > 0) {
        nextHovered = 'gcs-hive-pod';
      } else if (scratchRaycaster.intersectObject(truckBuilt.group, true).length > 0) {
        nextHovered = 'ew-truck';
      } else if (scratchRaycaster.intersectObject(outpostBuilt.group, true).length > 0) {
        nextHovered = 'radar-outpost';
      }
      if (nextHovered !== hoveredAnchorId) {
        hoveredAnchorId = nextHovered;
        renderer.domElement.style.cursor = nextHovered ? 'pointer' : 'grab';
      }
    };

    const handlePointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY) > 6) {
        return; // Orbit drag — do not fire click-to-mutate
      }
      if (!getNdcFromPointer(ev)) return;
      scratchRaycaster.setFromCamera(scratchNdc, camera);

      // 1. Click UAV -> Inject / toggle Byzantine fault on that exact UAV
      const uavHits = scratchRaycaster.intersectObject(uavBodyInstanced, false);
      if (uavHits.length > 0 && uavHits[0].instanceId !== undefined) {
        callbacksRef.current.onToggleDroneByzantine(uavHits[0].instanceId);
        return;
      }

      // 1b. Click Autonomous Swarm Hive Pod / Anti-Jam Radar / UGV Rover -> Cycle Choreography Phase
      if (scratchRaycaster.intersectObject(livingActors.gcsPadGroup, true).length > 0) {
        const nextPhase = activityDirector.nextPhase();
        activityDirector.setAutoCycle(false);
        callbacksRef.current.onAutoCycleSync(false);
        callbacksRef.current.onActivityPhaseSync(nextPhase);
        audioFoley.triggerPhaseCue(nextPhase);
        syncStateToScene();
        return;
      }

      // 2. Click Alpine Canyon Terrain -> Reposition 8x8 Mobile EW Jammer Truck & RF Dome live
      const terrHits = scratchRaycaster.intersectObject(terrainMesh, false);
      if (terrHits.length > 0) {
        const pt = terrHits[0].point;
        const clampedX = Math.max(-72, Math.min(72, Math.round(pt.x)));
        const clampedZ = Math.max(-72, Math.min(72, Math.round(pt.z)));
        const groundY = sampleAlpineCanyonHeight(clampedX, clampedZ);
        callbacksRef.current.onRepositionJammer({
          x: clampedX,
          y: Math.max(28, Math.round(groundY + 26)),
          z: clampedZ,
        });
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Reduced-motion preference listener
    const reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = reducedMotionQuery?.matches ?? false;
    const handleReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
    };
    reducedMotionQuery?.addEventListener?.('change', handleReducedMotionChange);

    // -----------------------------------------------------------------------
    // 9. Zero-Allocation Studio Frame Loop (Zero setState in rAF! Rule 9)
    // -----------------------------------------------------------------------
    let simTime = 7.2;
    let rotorAngle = 0;
    let lastHudUpdateMs = 0;

    runtime.start((dt, elapsedSec) => {
      const cfg = liveConfigRef.current;
      const motionScale = prefersReducedMotion ? 0.16 : 1.0;
      const jamC: Tuple3 = [cfg.jamming.center.x, cfg.jamming.center.y, cfg.jamming.center.z];

      // Update custom GLSL uniforms
      updateSkyUniforms(skyMat, currentAtmo, elapsedSec);
      terrainMat.uniforms.uTime.value = elapsedSec;
      riverMat.uniforms.uTime.value = elapsedSec;
      windMat.uniforms.uTime.value = elapsedSec;
      lidarMat.uniforms.uTime.value = elapsedSec;
      vioDomeMat.uniforms.uTime.value = elapsedSec;
      vioDomeMat.uniforms.uJamRatio.value = cfg.jamming.enabled ? 0.85 : 0.12;

      // Rotate outpost radar & EW phased-array dish smoothly
      outpostBuilt.radarDish.rotation.y = elapsedSec * 1.15 * motionScale;
      truckBuilt.antennaHead.rotation.y = Math.sin(elapsedSec * 0.72) * 0.65;

      // Step Wave 21B Activity Director & update Autonomous Hive Pod, Anti-Jam Radar Dish, UGV Rover & 3 Hero SAR Drones
      const prevActPhase = activityDirector.getPhase();
      const actDt = cfg.liveMotion ? dt * motionScale : 0;
      const actFrame = activityDirector.step(actDt);
      externalTargetsScratch.jammerWorldPos[0] = jamC[0];
      externalTargetsScratch.jammerWorldPos[1] = jamC[1];
      externalTargetsScratch.jammerWorldPos[2] = jamC[2];
      externalTargetsScratch.jammerEnabled = cfg.jamming.enabled;
      externalTargetsScratch.swarmCentroidWorldPos[0] = scratchCentroid.x;
      externalTargetsScratch.swarmCentroidWorldPos[1] = scratchCentroid.y;
      externalTargetsScratch.swarmCentroidWorldPos[2] = scratchCentroid.z;
      livingActors.update(actFrame, actDt, motionScale, externalTargetsScratch);
      if (actFrame.phase !== prevActPhase) {
        callbacksRef.current.onActivityPhaseSync(actFrame.phase);
        audioFoley.triggerPhaseCue(actFrame.phase);
      }

      // Update Fresnel Hex RF Jamming Dome anchored over the 8x8 Truck phased-array emitter
      jamDomeMesh.visible = cfg.jamming.enabled;
      if (cfg.jamming.enabled) {
        const pulse = 1.0 + 0.02 * Math.sin(elapsedSec * 3.1);
        const truckBaseY = Math.max(CANYON_WATER_Y + 0.35, sampleAlpineCanyonHeight(jamC[0], jamC[2]));
        const domeCenterY = Math.max(truckBaseY + cfg.jamming.radius_m * 0.62, jamC[1] - 6.0);
        jamDomeMesh.position.set(jamC[0], domeCenterY, jamC[2]);
        jamDomeMesh.scale.setScalar(cfg.jamming.radius_m * pulse);
        const waveR = (elapsedSec * 9.5) % (cfg.jamming.radius_m * 1.4);
        updateVolumetricFieldUniforms(jamDomeMat, elapsedSec, {
          pulseOrigin: [jamC[0], truckBaseY + 8.4, jamC[2]],
          pulseRadius: waveR,
        });
      }

      // Live deterministic 3D ORCA + Boids kinematics step
      if (cfg.liveMotion) {
        const stepDt = Math.min(0.08, Math.max(0.012, dt * 1.35 * motionScale));
        simTime += stepDt;
        const rawSlots = generateFormationSlots(cfg.formation, activeDroneCount, simTime);
        const targets = rawSlots.map((slot) =>
          adjustSlotAroundJamming(slot, cfg.jamming.enabled, jamC, cfg.jamming.radius_m),
        );

        const posSlice = livePos.slice(0, activeDroneCount);
        const velSlice = liveVel.slice(0, activeDroneCount);
        const blend = 1 - Math.exp(-12.0 * dt);

        for (let i = 0; i < activeDroneCount; i++) {
          const pi = posSlice[i];
          const vi = velSlice[i];
          const ti = targets[i];

          const dx = ti[0] - pi[0];
          const dy = ti[1] - pi[1];
          const dz = ti[2] - pi[2];
          const dT = Math.sqrt(dx * dx + dy * dy + dz * dz);
          let vpx = dT > 0.01 ? (dx / dT) * Math.min(14.0, dT * 1.08) : 0;
          let vpy = dT > 0.01 ? (dy / dT) * Math.min(14.0, dT * 1.08) : 0;
          let vpz = dT > 0.01 ? (dz / dT) * Math.min(14.0, dT * 1.08) : 0;

          if (cfg.jamming.enabled) {
            const fx = pi[0] - jamC[0];
            const fy = pi[1] - jamC[1];
            const fz = pi[2] - jamC[2];
            const dJ = Math.sqrt(fx * fx + fy * fy + fz * fz);
            const guardR = cfg.jamming.radius_m * 1.18;
            if (dJ < guardR && dJ > 0.01) {
              const ux = fx / dJ;
              const uy = fy / dJ;
              const uz = fz / dJ;
              const urg = (guardR - dJ) / guardR;
              vpx += ux * (11.5 * urg + 3.5) - uz * (5.2 * urg + 1.5);
              vpy += uy * (11.5 * urg + 3.5) + 2.4 * urg;
              vpz += uz * (11.5 * urg + 3.5) + ux * (5.2 * urg + 1.5);
            }
          }

          if (actFrame.cbfHazard.intensity > 0.1) {
            const hx = pi[0] - CBF_HAZARD_CENTER[0];
            const hy = pi[1] - CBF_HAZARD_CENTER[1];
            const hz = pi[2] - CBF_HAZARD_CENTER[2];
            const dH = Math.sqrt(hx * hx + hy * hy + hz * hz);
            const cbfGuardR = CBF_HAZARD_RADIUS_M + 6.5;
            if (dH < cbfGuardR && dH > 0.01) {
              const ux = hx / dH;
              const uy = hy / dH;
              const uz = hz / dH;
              const urg = (cbfGuardR - dH) / cbfGuardR;
              vpx += ux * (12.0 * urg + 4.0) - uz * (5.5 * urg + 1.8);
              vpy += uy * (12.0 * urg + 4.0) + 2.2 * urg;
              vpz += uz * (12.0 * urg + 4.0) + ux * (5.5 * urg + 1.8);
            }
          }

          if (quarantinedFlags[i]) {
            vpx = Math.sin(simTime * 0.8 + i) * 2.2;
            vpy = (20.0 - pi[1]) * 0.45;
            vpz = Math.cos(simTime * 0.8 + i) * 2.2;
          }

          const orca = computeOrcaVelocity3d(
            i,
            posSlice,
            velSlice,
            [vpx, vpy, vpz],
            quarantinedFlags,
            cfg.safetyRadiusM,
            14.5,
            stepDt,
          );

          liveVel[i][0] = vi[0] + (orca.velocity[0] - vi[0]) * blend;
          liveVel[i][1] = vi[1] + (orca.velocity[1] - vi[1]) * blend;
          liveVel[i][2] = vi[2] + (orca.velocity[2] - vi[2]) * blend;
        }

        for (let i = 0; i < activeDroneCount; i++) {
          livePos[i][0] += liveVel[i][0] * stepDt;
          const groundFloor = Math.max(8.5, sampleAlpineCanyonHeight(livePos[i][0], livePos[i][2]) + 6.5);
          livePos[i][1] = Math.max(groundFloor, livePos[i][1] + liveVel[i][1] * stepDt);
          livePos[i][2] += liveVel[i][2] * stepDt;
        }
      }

      // Sync 3 InstancedMeshes (Bodies, Rotors, Strobes) in-place
      rotorAngle += dt * 26.0 * motionScale;
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let speedSum = 0;
      let uwbFallbackLiveCount = 0;

      for (let i = 0; i < activeDroneCount; i++) {
        const p = livePos[i];
        const v = liveVel[i];
        cx += p[0];
        cy += p[1];
        cz += p[2];
        speedSum += Math.hypot(v[0], v[1], v[2]);

        const yaw = Math.atan2(-v[0], -v[2]);
        const pitch = THREE.MathUtils.clamp(v[2] * 0.022, -0.28, 0.28);
        const roll = THREE.MathUtils.clamp(-v[0] * 0.026, -0.34, 0.34);

        scratchDronePos.set(p[0], p[1], p[2]);
        scratchDroneEuler.set(pitch, yaw, roll, 'YXZ');
        scratchDroneQuat.setFromEuler(scratchDroneEuler);

        // Draw 1: UAV Carbon Body
        scratchMat.compose(scratchDronePos, scratchDroneQuat, scratchScale);
        uavBodyInstanced.setMatrixAt(i, scratchMat);

        // State color coding
        let hex = COLOR_EMERALD;
        if (quarantinedFlags[i]) {
          hex = COLOR_CRIMSON;
        } else if (i === leaderIndex) {
          hex = COLOR_GOLD;
        } else if (cfg.jamming.enabled) {
          const dj = Math.hypot(p[0] - jamC[0], p[1] - jamC[1], p[2] - jamC[2]);
          if (dj < cfg.jamming.radius_m * 1.48) {
            hex = COLOR_ICE_CYAN;
            uwbFallbackLiveCount += 1;
          }
        }
        scratchColor.setHex(hex);
        strobeInstanced.setColorAt(i, scratchColor);

        // Draw 3: Strobe + Halo (emphasize Leader & Quarantined & Selected)
        const isFeatured =
          i === leaderIndex || quarantinedFlags[i] || i === cfg.selectedDroneIdx;
        const haloScale = isFeatured ? 1.55 : 0.95;
        scratchStrobeScale.set(haloScale, haloScale, haloScale);
        scratchMat.compose(scratchDronePos, scratchDroneQuat, scratchStrobeScale);
        strobeInstanced.setMatrixAt(i, scratchMat);

        // Draw 2: 4 Spinning Rotors packed into single InstancedMesh
        for (let r = 0; r < 4; r++) {
          const off = ROTOR_LOCAL_OFFSETS[r];
          scratchRotorOffset.set(off[0] * 1.42, off[1] * 1.42, off[2] * 1.42);
          scratchRotorOffset.applyQuaternion(scratchDroneQuat);
          scratchRotorPos.copy(scratchDronePos).add(scratchRotorOffset);
          const dir = r % 2 === 0 ? 1 : -1;
          scratchRotorSpin.setFromAxisAngle(yAxis, dir * rotorAngle + i * 0.7);
          scratchRotorQuat.copy(scratchDroneQuat).multiply(scratchRotorSpin);
          scratchMat.compose(scratchRotorPos, scratchRotorQuat, scratchRotorScale);
          rotorInstanced.setMatrixAt(i * 4 + r, scratchMat);
        }
      }

      uavBodyInstanced.instanceMatrix.needsUpdate = true;
      rotorInstanced.instanceMatrix.needsUpdate = true;
      strobeInstanced.instanceMatrix.needsUpdate = true;
      if (strobeInstanced.instanceColor) strobeInstanced.instanceColor.needsUpdate = true;

      // Update single-pass InstancedMesh LiDAR avoidance cones & wind-shear ribbons
      windGroup.visible = cfg.showLidarAndWind;
      lidarInstanced.visible = cfg.showLidarAndWind && activeDroneCount > 0;
      if (lidarInstanced.visible) {
        const activeCones = Math.min(maxLidarCones, Math.ceil(activeDroneCount / 5));
        lidarInstanced.count = activeCones;
        scratchDroneEuler.set(0, 0, 0, 'YXZ');
        scratchDroneQuat.setFromEuler(scratchDroneEuler);
        scratchRotorScale.set(1, 1, 1);
        for (let k = 0; k < activeCones; k++) {
          const idx = Math.min(activeDroneCount - 1, k * 5);
          scratchDronePos.set(livePos[idx][0], livePos[idx][1] - 0.55, livePos[idx][2]);
          scratchMat.compose(scratchDronePos, scratchDroneQuat, scratchRotorScale);
          lidarInstanced.setMatrixAt(k, scratchMat);
        }
        lidarInstanced.instanceMatrix.needsUpdate = true;
        scratchRotorScale.set(1.42, 1.42, 1.42);
      }

      // Update GPS-Denied VIO Cutaway Shell around leader/selected UAV
      const vioIdx = cfg.selectedDroneIdx ?? leaderIndex;
      const vp = livePos[vioIdx] ?? livePos[0];
      vioDomeMesh.position.set(vp[0], vp[1], vp[2]);
      vioDomeMesh.rotation.y = elapsedSec * 0.45;
      vioDomeMesh.scale.setScalar(cfg.vioCutawayActive ? 1.55 : 0.72);
      vioDomeMat.uniforms.uOpacity.value = cfg.vioCutawayActive ? 0.86 : 0.36;

      // Draw 4: Single pre-allocated LineSegments for ALL UWB Mesh + ORCA Avoidance + Drop Lines
      let segIdx = 0;
      const writeSegment = (
        ax: number,
        ay: number,
        az: number,
        bx: number,
        by: number,
        bz: number,
        r: number,
        g: number,
        b: number,
      ) => {
        if (segIdx >= MAX_LINE_SEGMENTS) return;
        const o = segIdx * 6;
        linePositions[o] = ax;
        linePositions[o + 1] = ay;
        linePositions[o + 2] = az;
        linePositions[o + 3] = bx;
        linePositions[o + 4] = by;
        linePositions[o + 5] = bz;
        lineColors[o] = r;
        lineColors[o + 1] = g;
        lineColors[o + 2] = b;
        lineColors[o + 3] = r;
        lineColors[o + 4] = g;
        lineColors[o + 5] = b;
        segIdx += 1;
      };

      if (cfg.showUwbLinks) {
        const rangeSq = cfg.uwbRangeM * cfg.uwbRangeM;
        for (let i = 0; i < activeDroneCount && segIdx < MAX_LINE_SEGMENTS - 90; i++) {
          if (quarantinedFlags[i]) continue;
          let perNode = 0;
          for (let j = i + 1; j < activeDroneCount && perNode < 4; j++) {
            if (quarantinedFlags[j]) continue;
            const dx = livePos[i][0] - livePos[j][0];
            const dy = livePos[i][1] - livePos[j][1];
            const dz = livePos[i][2] - livePos[j][2];
            if (dx * dx + dy * dy + dz * dz <= rangeSq) {
              writeSegment(
                livePos[i][0],
                livePos[i][1],
                livePos[i][2],
                livePos[j][0],
                livePos[j][1],
                livePos[j][2],
                0.22,
                0.76,
                0.96,
              );
              perNode += 1;
            }
          }
        }

        // Leader gossip links (phosphor emerald)
        const lp = livePos[leaderIndex] ?? livePos[0];
        for (let i = 0; i < activeDroneCount && segIdx < MAX_LINE_SEGMENTS - 64; i += 2) {
          if (i === leaderIndex || quarantinedFlags[i]) continue;
          writeSegment(
            lp[0],
            lp[1],
            lp[2],
            livePos[i][0],
            livePos[i][1],
            livePos[i][2],
            0.22,
            0.84,
            0.55,
          );
        }
      }

      // Anti-Jam Phased-Array UWB Radar telemetry links to the 3 Hero SAR Drones & EW Jammer Dome
      livingActors.getRadarFeedWorldPos(scratchRadarFeedPos);
      livingActors.getRoverOpticsWorldPos(scratchRoverOpticsPos);
      for (let h = 0; h < 3 && segIdx < MAX_LINE_SEGMENTS; h++) {
        const hp = actFrame.heroDrones[h].position;
        if (actFrame.phase === 'cbf_evade') {
          writeSegment(
            scratchRadarFeedPos.x,
            scratchRadarFeedPos.y,
            scratchRadarFeedPos.z,
            hp[0],
            hp[1],
            hp[2],
            0.98,
            0.75,
            0.14,
          );
        } else {
          writeSegment(
            scratchRadarFeedPos.x,
            scratchRadarFeedPos.y,
            scratchRadarFeedPos.z,
            hp[0],
            hp[1],
            hp[2],
            0.2,
            0.85,
            0.62,
          );
        }
      }
      // Anti-Jam AESA counter-tracking lock vector toward active RF Jammer Dome
      if (cfg.jamming.enabled && segIdx < MAX_LINE_SEGMENTS) {
        writeSegment(
          scratchRadarFeedPos.x,
          scratchRadarFeedPos.y,
          scratchRadarFeedPos.z,
          jamC[0],
          jamC[1],
          jamC[2],
          0.98,
          0.55,
          0.22,
        );
      }
      // UGV Relay Rover Laser Designator UWB sync link to lead airborne Hero SAR drone
      if (segIdx < MAX_LINE_SEGMENTS) {
        const leadHp = actFrame.heroDrones[0].position;
        writeSegment(
          scratchRoverOpticsPos.x,
          scratchRoverOpticsPos.y,
          scratchRoverOpticsPos.z,
          leadHp[0],
          leadHp[1],
          leadHp[2],
          0.22,
          0.86,
          0.98,
        );
      }

      for (let i = 0; i < activeDroneCount && segIdx < MAX_LINE_SEGMENTS; i++) {
        const p = livePos[i];
        const gy = Math.max(CANYON_WATER_Y, sampleAlpineCanyonHeight(p[0], p[2]));
        if (quarantinedFlags[i]) {
          writeSegment(p[0], p[1], p[2], p[0], gy, p[2], 0.95, 0.25, 0.36);
        } else {
          writeSegment(p[0], p[1], p[2], p[0], gy, p[2], 0.26, 0.42, 0.44);
        }
      }

      swarmLinesGeo.setDrawRange(0, segIdx * 2);
      (swarmLinesGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (swarmLinesGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

      // Update procedural Web Audio Alpine UAV & LiDAR SAR foley (strictly no-op when muted)
      const invN = 1 / Math.max(1, activeDroneCount);
      if (audioFoley.isEnabled()) {
        audioFoley.updateTelemetry({
          avgSpeedMs: speedSum * invN,
          phase: actFrame.phase,
          droneCount: activeDroneCount,
          jammingActive: cfg.jamming.enabled,
          liveMotion: cfg.liveMotion,
          dt,
        });
      }

      // Smooth C2 Guided Cinematic Camera Tour OR exponential camera preset transitions
      scratchCentroid.set(cx * invN, cy * invN, cz * invN);
      runtime.setHeroTarget(scratchCentroid, 12.0);
      if (guidedTour.isActive()) {
        const tourDt = dt * (prefersReducedMotion ? 1.5 : 1.0);
        const tourSubSteps = runtime.renderTier === 'balanced-swiftshader' ? 4 : 1;
        let stopChanged = false;
        let tf = guidedTour.getCurrentFrame();
        for (let s = 0; s < tourSubSteps; s++) {
          const tourStep = guidedTour.step(tourDt);
          tf = tourStep.frame;
          if (tourStep.stopChanged) stopChanged = true;
        }
        camera.position.set(tf.position[0], tf.position[1], tf.position[2]);
        controls.target.set(tf.target[0], tf.target[1], tf.target[2]);
        camera.lookAt(controls.target);
        if (stopChanged) {
          const nextStop = guidedTour.getCurrentStop();
          activityDirector.setPhase(nextStop.linkedPhase, true);
          callbacksRef.current.onAutoCycleSync(false);
          callbacksRef.current.onActivityPhaseSync(nextStop.linkedPhase);
          callbacksRef.current.onTourStateSync(true, nextStop.index, nextStop.id);
          audioFoley.triggerTourCue(nextStop.index);
        }
      } else {
        if (presetChangedRef.current) {
          if (cfg.cameraPreset === 'TOP_DOWN') {
            scratchDesiredPos.set(0, 148, 12);
            scratchDesiredTarget.set(0, 24, 0);
          } else if (cfg.cameraPreset === 'CHASE') {
            const lp = livePos[leaderIndex] ?? [0, 42, -26];
            scratchDesiredPos.set(lp[0] - 26, lp[1] + 15, lp[2] - 34);
            scratchDesiredTarget.copy(scratchCentroid);
          } else if (cfg.cameraPreset === 'JAMMER_MACRO') {
            const truckY = Math.max(1.0, sampleAlpineCanyonHeight(jamC[0], jamC[2]));
            scratchDesiredPos.set(jamC[0] + 34, truckY + 26, jamC[2] + 38);
            scratchDesiredTarget.set(jamC[0], truckY + 12, jamC[2]);
          } else {
            // CANYON_HERO: foreground Autonomous Swarm Hive Pad + Anti-Jam Radar + UGV Rover + Alpine Canyon Swarm
            scratchDesiredPos.set(88.5, heroCamY, 95.5);
            scratchDesiredTarget.set(14.0, 27.0, 2.0);
          }

          const alpha = prefersReducedMotion ? 0.65 : 1 - Math.exp(-7.5 * dt);
          camera.position.lerp(scratchDesiredPos, alpha);
          controls.target.lerp(scratchDesiredTarget, alpha);
          if (
            camera.position.distanceTo(scratchDesiredPos) < 0.7 &&
            controls.target.distanceTo(scratchDesiredTarget) < 0.7
          ) {
            presetChangedRef.current = false;
          }
        } else if (cfg.cameraPreset === 'CHASE') {
          controls.target.lerp(scratchCentroid, 1 - Math.exp(-3.5 * dt));
        }

        controls.update();
      }

      // Update projected 3D Hover/Selected Callout Pin via direct DOM refs (ZERO setState!)
      const cardEl = calloutCardRef.current;
      if (cardEl) {
        const activeSelectedId =
          cfg.selectedDroneIdx !== null ? `uav-${cfg.selectedDroneIdx}` : null;
        const pins = calloutManager.projectVisiblePins(
          calloutAnchors,
          { hoveredId: hoveredAnchorId, selectedId: activeSelectedId },
          camera,
          cachedW || initW,
          cachedH || initH,
        );
        const pin = pins[0];
        if (pin) {
          cardEl.style.opacity = '1';
          cardEl.style.transform = `translate3d(${Math.round(pin.cardX)}px, ${Math.round(pin.cardY)}px, 0)`;
          if (calloutTitleRef.current) calloutTitleRef.current.textContent = pin.title;
          if (calloutSubRef.current) calloutSubRef.current.textContent = pin.subtitle ?? '';
          if (calloutBadgeRef.current) calloutBadgeRef.current.textContent = pin.badge ?? '';
        } else {
          cardEl.style.opacity = '0';
        }
      }

      // Direct DOM mutation for credible <= 60 FPS telemetry pill (Rule 3 & Rule 9)
      const nowMs = performance.now();
      if (nowMs - lastHudUpdateMs >= 420) {
        lastHudUpdateMs = nowMs;
        const stats = runtime.getFrameStats();
        if (fpsPillRef.current) {
          const tierTag = stats.tier === 'high-gpu' ? 'GPU' : 'SW';
          fpsPillRef.current.textContent = stats.paused
            ? `PAUSED · 0ms | ${tierTag}`
            : `${stats.fps} FPS · ${stats.cpuWorkMs.toFixed(1)}ms | ${tierTag}`;
        }
        if (liveReadoutRef.current) {
          liveReadoutRef.current.textContent = `${activeDroneCount} UAV · ${uwbFallbackLiveCount} UWB-VIO · ${segIdx} LINKS`;
        }
      }
    });

    return () => {
      syncSceneRef.current = null;
      zoomCameraRef.current = null;
      directorRef.current = null;
      tourActionsRef.current = null;
      audioRef.current = null;
      guidedTour.cancel();
      audioFoley.dispose();
      reducedMotionQuery?.removeEventListener?.('change', handleReducedMotionChange);
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('end', handleControlsEnd);
      renderer.domElement.removeEventListener('wheel', handleCanvasWheel);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      runtime.dispose();
    };
  }, []);

  const cameraPresets: CameraPreset[] = ['CANYON_HERO', 'CHASE', 'JAMMER_MACRO', 'TOP_DOWN'];
  const atmoPresets: Array<{ id: AlpineAtmospherePreset; label: string }> = [
    { id: 'predawn', label: t.atmosphere.predawn },
    { id: 'noon', label: t.atmosphere.noon },
    { id: 'nvg-night', label: t.atmosphere.nvgNight },
  ];

  const activeAtmoLabel =
    atmospherePreset === 'noon'
      ? t.atmosphere.noon
      : atmospherePreset === 'nvg-night'
        ? t.atmosphere.nvgNight
        : t.atmosphere.predawn;

  return (
    <div className="viewport-frame">
      {webglFailed ? (
        <SvgRadarFallback
          drones={drones}
          uwbLinks={uwbLinks}
          jamming={jamming}
          showUwbLinks={showUwbLinks}
          t={t}
        />
      ) : (
        <div
          ref={hostRef}
          className="viewport-canvas-host"
          aria-label="Interactive 3D Alpine Canyon UAV Swarm Airspace"
        />
      )}

      {/* Projected 3D Hover / Click Callout Pin (direct DOM ref, zero setState in rAF) */}
      <div
        ref={calloutCardRef}
        className="spatial-callout-pin"
        style={{ opacity: 0 }}
        aria-hidden="true"
      >
        <div className="spatial-callout-head">
          <div ref={calloutTitleRef} className="spatial-callout-title" />
          <span ref={calloutBadgeRef} className="spatial-callout-badge" />
        </div>
        <div ref={calloutSubRef} className="spatial-callout-sub" />
      </div>

      {/* Top HUD Bar: Crisp Semi-Opaque Tactical Olive-Charcoal (ZERO, Rule 11) */}
      <div className="viewport-hud-top">
        <div className="hud-left-cluster">
          <div className="hud-tag" data-testid="hud-mode-status">
            {t.scene.viewportTag} // {t.cameras[cameraPreset]} · {activeAtmoLabel}
            {vioCutawayActive ? ' · VIO CUTAWAY' : ''}
          </div>
          <span
            ref={fpsPillRef}
            className="fps-telemetry-pill"
            data-testid="fps-telemetry-pill"
            title={t.shortcuts.fpsLabel}
          >
            60 FPS · 2.1ms | SW
          </span>
          {tourActive && (
            <div
              className="tour-caption-pill"
              data-testid="guided-tour-caption"
              role="status"
              aria-live="polite"
            >
              <span className="tour-pulse-dot" aria-hidden="true" />
              <span className="tour-caption-text">
                {t.tour.badgePrefix} {tourStopIndex + 1}/4 · {t.tour.stops[tourStopId]}
              </span>
              <button
                type="button"
                className="tour-step-btn"
                onClick={() => tourActionsRef.current?.prev()}
                aria-label={t.tour.prevBtn}
                title={t.tour.prevBtn}
              >
                &lt;
              </button>
              <button
                type="button"
                className="tour-step-btn"
                onClick={() => tourActionsRef.current?.next()}
                aria-label={t.tour.nextBtn}
                title={t.tour.nextBtn}
              >
                &gt;
              </button>
            </div>
          )}
        </div>

        <div className="hud-right-cluster">
          <div className="camera-bar" role="group" aria-label={t.scene.cameraLabel}>
            {cameraPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`cam-btn ${!tourActive && cameraPreset === preset ? 'active' : ''}`}
                onClick={() => handleCameraPresetClick(preset)}
              >
                {t.cameras[preset]}
              </button>
            ))}
            <button
              type="button"
              className="cam-btn"
              onClick={() => zoomCameraRef.current?.(0.84)}
              aria-label="Zoom In 3D Camera"
              title="Zoom In (Ctrl + Scroll)"
            >
              +
            </button>
            <button
              type="button"
              className="cam-btn"
              onClick={() => zoomCameraRef.current?.(1.18)}
              aria-label="Zoom Out 3D Camera"
              title="Zoom Out (Ctrl + Scroll)"
            >
              -
            </button>
          </div>

          <div className="camera-bar" role="group" aria-label="Atmosphere Lighting">
            {atmoPresets.map((ap) => (
              <button
                key={ap.id}
                type="button"
                className={`cam-btn ${atmospherePreset === ap.id ? 'active-atmo' : ''}`}
                onClick={() => onAtmosphereChange(ap.id)}
              >
                {ap.label}
              </button>
            ))}
            <button
              type="button"
              className={`cam-btn ${vioCutawayActive ? 'active-vio' : ''}`}
              onClick={onVioCutawayToggle}
            >
              {t.scene.vioCutawayBtn}
            </button>
          </div>

          <div className="camera-bar" role="group" aria-label={t.tour.ariaLabel}>
            <button
              type="button"
              className={`cam-btn cam-pill-icon ${tourActive ? 'active-tour' : ''}`}
              data-testid="guided-tour-toggle"
              aria-pressed={tourActive}
              onClick={() => tourActionsRef.current?.toggle()}
              title={t.tour.ariaLabel}
            >
              <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                {tourActive ? (
                  <rect x="3.5" y="3.5" width="9" height="9" rx="1.5" fill="currentColor" />
                ) : (
                  <path
                    d="M4.2 3.1L12.8 8L4.2 12.9V3.1Z"
                    fill="currentColor"
                  />
                )}
              </svg>
              <span>
                {tourActive ? `${t.tour.stopBtn} (${tourStopIndex + 1}/4)` : t.tour.startBtn}
              </span>
            </button>
            <button
              type="button"
              className={`cam-btn cam-pill-icon ${soundEnabled ? 'active-sound' : ''}`}
              data-testid="audio-foley-toggle"
              aria-pressed={soundEnabled}
              aria-label={t.audio.ariaLabel}
              onClick={handleToggleSound}
              title={t.audio.ariaLabel}
            >
              <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M2.5 6H5.6L9.2 3.1V12.9L5.6 10H2.5V6Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                {soundEnabled ? (
                  <path
                    d="M11.4 5.5C12.3 6.2 12.8 7.1 12.8 8C12.8 8.9 12.3 9.8 11.4 10.5M13.2 3.8C14.5 4.9 15.2 6.4 15.2 8C15.2 9.6 14.5 11.1 13.2 12.2"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    d="M11.3 5.8L14.7 10.2M14.7 5.8L11.3 10.2"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <span>{soundEnabled ? t.audio.soundOn : t.audio.soundOff}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom HUD Bar: Wave 18 4-Phase Living World Choreography Bar + Color Legend */}
      <div className="viewport-hud-bottom">
        <div
          className="activity-director-bar"
          role="group"
          aria-label={t.activityDirector.barLabel}
          data-testid="swarm-activity-director-bar"
        >
          <span className="activity-bar-tag">
            <span
              className={`activity-pulse-dot ${
                activityPhase === 'cbf_evade'
                  ? 'alert'
                  : activityPhase === 'lidar_sar_sweep'
                    ? 'cyan'
                    : ''
              }`}
              aria-hidden="true"
            />
            {t.activityDirector.barLabel}
          </span>
          {SWARM_ACTIVITY_PHASES.map((phaseMeta) => {
            const isActive = activityPhase === phaseMeta.id;
            const activeClass = isActive
              ? phaseMeta.id === 'cbf_evade'
                ? 'active-alert'
                : phaseMeta.id === 'lidar_sar_sweep'
                  ? 'active-cyan'
                  : 'active'
              : '';
            return (
              <button
                key={phaseMeta.id}
                type="button"
                className={`activity-phase-btn ${activeClass}`}
                aria-pressed={isActive}
                onClick={() => handleSelectActivityPhase(phaseMeta.id)}
              >
                {t.activityDirector.phases[phaseMeta.id]}
              </button>
            );
          })}
          <button
            type="button"
            className={`activity-auto-btn ${autoCycle ? 'active' : ''}`}
            aria-pressed={autoCycle}
            onClick={handleToggleAutoCycle}
          >
            {autoCycle ? t.activityDirector.autoOn : t.activityDirector.autoOff}
          </button>
        </div>

        <div className="hud-bottom-meta-row">
          <div className="hud-legend">
            <span className="legend-item">
              <span className="dot lime" />
              {t.scene.legendHealthy}
            </span>
            <span className="legend-item">
              <span className="dot cyan" />
              {t.scene.legendUwbFallback}
            </span>
            <span className="legend-item">
              <span className="dot amber" />
              {t.scene.legendLeader}
            </span>
            <span className="legend-item">
              <span className="dot red" />
              {t.scene.legendQuarantined}
            </span>
            <span className="legend-item">
              <span className="dot red-ring" />
              {t.scene.legendJammer}
            </span>
          </div>

          <div className="hud-right-hint">
            <span ref={liveReadoutRef} className="hud-live-counter">
              {drones.length} UAV · LIVE ORCA
            </span>
            <span className="hud-click-hint">{t.scene.clickHint}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
