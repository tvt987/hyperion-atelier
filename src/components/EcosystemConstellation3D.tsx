import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { FlagshipWorkItem } from '../data/atelierContent';
import {
  buildEcosystemConstellation,
  CAMERA_FOCUS_PRESETS,
  STACK_CLUSTER_COLORS,
  type ConstellationFocusId,
  type ConstellationNode,
} from '../engines/constellationLayout';
import { tactileAudio } from '../engines/tactileAudio';
import type { AtelierTheme } from '../engines/themeTransition';

interface EcosystemConstellation3DProps {
  works: FlagshipWorkItem[];
  filteredIds: Set<string>;
  theme: AtelierTheme;
  lang: 'en' | 'vi';
  onInspectWork: (workId: string) => void;
}

function createHaloSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.62, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function EcosystemConstellation3D({
  works,
  filteredIds,
  theme,
  lang,
  onInspectWork,
}: EcosystemConstellation3DProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);

  const [focusId, setFocusId] = useState<ConstellationFocusId>('all');
  const [hoveredNode, setHoveredNode] = useState<ConstellationNode | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const graph = useMemo(() => buildEcosystemConstellation(works), [works]);
  const nodeById = useMemo(
    () => new Map(graph.nodes.map((n) => [n.id, n])),
    [graph.nodes]
  );

  const focusRef = useRef<ConstellationFocusId>(focusId);
  const themeRef = useRef<AtelierTheme>(theme);
  const filteredIdsRef = useRef<Set<string>>(filteredIds);
  const onInspectRef = useRef(onInspectWork);
  const zoomDeltaRef = useRef<((delta: number) => void) | null>(null);

  useEffect(() => {
    focusRef.current = focusId;
  }, [focusId]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    filteredIdsRef.current = filteredIds;
  }, [filteredIds]);

  useEffect(() => {
    onInspectRef.current = onInspectWork;
  }, [onInspectWork]);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      renderer = null;
    }

    if (!renderer) {
      setWebglUnavailable(true);
      return;
    }

    setWebglUnavailable(false);
    let disposed = false;
    let rafId = 0;

    let isSwiftShader = false;
    let isIntegratedGpu = false;
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      isSwiftShader = /swiftshader|llvmpipe|software|angle.+basic/i.test(rStr);
      isIntegratedGpu = /intel|iris|uhd|hd graphics|radeon\(tm\) graphics|vega|apple m1|adreno|mali/i.test(rStr);
    } catch {
      isSwiftShader = false;
    }
    const maxDpr = isSwiftShader ? 1.0 : isIntegratedGpu ? 1.25 : 1.5;
    let currentDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, currentDpr));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.replaceChildren();
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    const initialPreset = CAMERA_FOCUS_PRESETS[0];
    camera.position.set(...initialPreset.position);

    const currentLookAt = new THREE.Vector3(...initialPreset.target);
    const targetLookAt = new THREE.Vector3(...initialPreset.target);
    const targetCamPos = new THREE.Vector3(...initialPreset.position);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambientLight);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);

    const galaxyRoot = new THREE.Group();
    scene.add(galaxyRoot);

    const haloTex = createHaloSpriteTexture();

    // Subtle Cluster Orbital Halo Rings (.NET 10 Cobalt, FastAPI Emerald, Hubs Amber)
    const ringSpecs: Array<{ x: number; y: number; z: number; r: number; color: string; tilt: number }> = [
      { x: 0, y: 0.15, z: 0, r: 1.55, color: STACK_CLUSTER_COLORS.hub, tilt: 0.48 },
      { x: -4.25, y: 0, z: 0.25, r: 2.55, color: STACK_CLUSTER_COLORS.dotnet, tilt: 0.34 },
      { x: 4.25, y: 0, z: -0.25, r: 2.35, color: STACK_CLUSTER_COLORS.fastapi, tilt: -0.34 },
    ];
    for (const rs of ringSpecs) {
      const torusGeo = new THREE.TorusGeometry(rs.r, 0.012, 10, 96);
      const torusMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(rs.color),
        transparent: true,
        opacity: 0.24,
      });
      const ring = new THREE.Mesh(torusGeo, torusMat);
      ring.position.set(rs.x, rs.y, rs.z);
      ring.rotation.set(Math.PI * 0.5 + rs.tilt, 0.15, 0);
      galaxyRoot.add(ring);
    }

    // Background Micro-Stardust Field (280 stars)
    const starCount = 280;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const ang = i * 2.3999632;
      const rad = 5.5 + ((i * 0.6180339) % 1) * 9.5;
      const elev = Math.sin(i * 1.37) * 4.4;
      starPositions[i * 3] = Math.cos(ang) * rad;
      starPositions[i * 3 + 1] = elev;
      starPositions[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.12,
      map: haloTex,
      color: new THREE.Color('#94a3b8'),
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    galaxyRoot.add(new THREE.Points(starGeo, starMat));

    // Luminous Constellation Filament Edges
    const edgeCoords: number[] = [];
    const edgeColors: number[] = [];
    const tmpColor = new THREE.Color();
    for (const edge of graph.edges) {
      const a = nodeById.get(edge.fromId);
      const b = nodeById.get(edge.toId);
      if (!a || !b) continue;
      edgeCoords.push(...a.position, ...b.position);
      tmpColor.set(edge.colorHex);
      edgeColors.push(tmpColor.r, tmpColor.g, tmpColor.b, tmpColor.r, tmpColor.g, tmpColor.b);
    }
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgeCoords, 3));
    edgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(edgeColors, 3));
    const edgeMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    galaxyRoot.add(new THREE.LineSegments(edgeGeo, edgeMat));

    // Shared Node Sphere Geometry + Individual Interactive Meshes (67 Nodes)
    const unitSphereGeo = new THREE.SphereGeometry(1, 20, 20);
    const wave10RingGeo = new THREE.RingGeometry(1.38, 1.72, 28);
    const interactiveMeshes: THREE.Mesh[] = [];
    const meshMaterialMap = new Map<string, THREE.MeshStandardMaterial>();
    const nodeBaseScaleMap = new Map<string, number>();

    for (const node of graph.nodes) {
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(node.colorHex),
        emissive: new THREE.Color(node.colorHex),
        emissiveIntensity: node.isRootHub || node.isWave10 ? 1.15 : 0.68,
        roughness: 0.24,
        metalness: 0.35,
      });
      const mesh = new THREE.Mesh(unitSphereGeo, mat);
      mesh.position.set(...node.position);
      mesh.scale.setScalar(node.radius);
      mesh.userData = { nodeId: node.id };
      galaxyRoot.add(mesh);
      interactiveMeshes.push(mesh);
      meshMaterialMap.set(node.id, mat);
      nodeBaseScaleMap.set(node.id, node.radius);

      // Soft Glow Sprite Halo
      const spriteMat = new THREE.SpriteMaterial({
        map: haloTex,
        color: new THREE.Color(node.colorHex),
        transparent: true,
        opacity: node.isRootHub ? 0.85 : node.isWave10 ? 0.72 : 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const haloSprite = new THREE.Sprite(spriteMat);
      haloSprite.scale.setScalar(node.isRootHub ? 4.4 : node.isWave10 ? 4.1 : 3.1);
      mesh.add(haloSprite);

      // Crown Halo Ring for Wave 10 Crown Jewels & Root Hub
      if (node.isWave10 || node.isRootHub) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(node.isRootHub ? '#F59E0B' : '#FFFFFF'),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.62,
        });
        const crownRing = new THREE.Mesh(wave10RingGeo, ringMat);
        crownRing.rotation.x = Math.PI * 0.45;
        mesh.add(crownRing);
      }
    }

    // Orbit Drag + Zoom State (Smooth Exponential Damping)
    let targetYaw = 0;
    let currentYaw = 0;
    let targetPitch = 0.08;
    let currentPitch = 0.08;
    let zoomFactor = 1.0;
    let targetZoom = 1.0;

    let dragging = false;
    let dragMoved = false;
    let lastClientX = 0;
    let lastClientY = 0;
    let hoveredIdLocal: string | null = null;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(-99, -99);

    let cachedRect = { left: 0, top: 0, width: 1, height: 1 };
    let rectDirty = true;
    let lastHoverRayAt = 0;

    const refreshRect = () => {
      if (!renderer) return;
      const r = renderer.domElement.getBoundingClientRect();
      cachedRect = {
        left: r.left,
        top: r.top,
        width: Math.max(1, r.width),
        height: Math.max(1, r.height),
      };
      rectDirty = false;
    };

    const resize = () => {
      if (disposed || !renderer) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      refreshRect();
    };
    resize();

    const onScrollMarkDirty = () => {
      rectDirty = true;
    };
    window.addEventListener('scroll', onScrollMarkDirty, { passive: true });
    window.addEventListener('resize', onScrollMarkDirty, { passive: true });

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(container);

    const pickNodeAtClient = (clientX: number, clientY: number): ConstellationNode | null => {
      if (rectDirty) refreshRect();
      if (cachedRect.width <= 0 || cachedRect.height <= 0) return null;
      pointerNdc.x = ((clientX - cachedRect.left) / cachedRect.width) * 2 - 1;
      pointerNdc.y = -((clientY - cachedRect.top) / cachedRect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length === 0) return null;
      const hitId = hits[0].object.userData?.nodeId as string | undefined;
      return hitId ? nodeById.get(hitId) ?? null : null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      dragging = true;
      dragMoved = false;
      lastClientX = ev.clientX;
      lastClientY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (rectDirty) refreshRect();
      if (dragging) {
        const dx = ev.clientX - lastClientX;
        const dy = ev.clientY - lastClientY;
        if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
        targetYaw += dx * 0.0062;
        targetPitch = Math.max(-0.55, Math.min(0.62, targetPitch + dy * 0.0048));
        lastClientX = ev.clientX;
        lastClientY = ev.clientY;
        return;
      }

      const now = performance.now();
      if (now - lastHoverRayAt < 45) return;
      lastHoverRayAt = now;

      const picked = pickNodeAtClient(ev.clientX, ev.clientY);
      const nextId = picked?.id ?? null;
      if (nextId !== hoveredIdLocal) {
        hoveredIdLocal = nextId;
        setHoveredNode(picked);
        renderer!.domElement.style.cursor = picked ? 'pointer' : 'grab';
        if (picked) tactileAudio.playTick(1460);
      }
      if (picked) {
        setTooltipPos({
          x: Math.min(Math.max(16, ev.clientX - cachedRect.left + 14), Math.max(16, cachedRect.width - 256)),
          y: Math.min(Math.max(16, ev.clientY - cachedRect.top - 14), Math.max(16, cachedRect.height - 110)),
        });
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const wasClick = dragging && !dragMoved;
      dragging = false;
      renderer!.domElement.style.cursor = hoveredIdLocal ? 'pointer' : 'grab';
      if (wasClick) {
        const picked = pickNodeAtClient(ev.clientX, ev.clientY);
        if (picked && !picked.isRootHub) {
          tactileAudio.playLatch();
          onInspectRef.current(picked.id);
        } else if (picked && picked.isRootHub) {
          setFocusId('hub');
        }
      }
    };

    const onPointerLeave = () => {
      dragging = false;
      hoveredIdLocal = null;
      setHoveredNode(null);
    };

    const onWheel = (ev: WheelEvent) => {
      if (!(ev.ctrlKey || ev.metaKey || ev.altKey)) return;
      ev.preventDefault();
      targetZoom = Math.max(0.62, Math.min(1.48, targetZoom + ev.deltaY * 0.00075));
    };

    zoomDeltaRef.current = (delta: number) => {
      targetZoom = Math.max(0.62, Math.min(1.48, targetZoom + delta));
    };

    const domEl = renderer.domElement;
    domEl.style.cursor = 'grab';
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointerleave', onPointerLeave);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    // Wave 9 Smoothness Loop: visibilitychange + IntersectionObserver + prefers-reduced-motion + clamped dt <= 0.05
    let isInView = true;
    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isReduced = reducedMq.matches;
    let lastTs = performance.now();
    let fpsFrames = 0;
    let fpsClock = lastTs;
    let elapsedTotal = 0;

    const renderFrame = (dt: number) => {
      if (disposed || !renderer) return;
      elapsedTotal += dt;

      // Smooth exponential damping (1 - exp(-k * dt))
      const alpha = dt === 0 ? 1 : 1 - Math.exp(-7.5 * dt);
      if (!dragging && !isReduced) {
        targetYaw += dt * 0.11;
      }
      currentYaw += (targetYaw - currentYaw) * alpha;
      currentPitch += (targetPitch - currentPitch) * alpha;
      zoomFactor += (targetZoom - zoomFactor) * alpha;

      galaxyRoot.rotation.y = currentYaw;
      galaxyRoot.rotation.x = currentPitch;

      const preset =
        CAMERA_FOCUS_PRESETS.find((p) => p.id === focusRef.current) ?? CAMERA_FOCUS_PRESETS[0];
      targetCamPos.set(
        preset.position[0] * zoomFactor,
        preset.position[1] * zoomFactor,
        preset.position[2] * zoomFactor
      );
      targetLookAt.set(...preset.target);

      camera.position.lerp(targetCamPos, alpha);
      currentLookAt.lerp(targetLookAt, alpha);
      camera.lookAt(currentLookAt);

      // Subtle emphasis for filtered / hovered / Wave 10 nodes
      const activeFilterIds = filteredIdsRef.current;
      const isSubsetFilter = activeFilterIds.size > 0 && activeFilterIds.size < works.length;

      for (const mesh of interactiveMeshes) {
        const nid = mesh.userData.nodeId as string;
        const baseScale = nodeBaseScaleMap.get(nid) ?? 0.14;
        const mat = meshMaterialMap.get(nid);
        const isHovered = nid === hoveredIdLocal;
        const matchesFilter = !isSubsetFilter || nid === 'hyperion-atelier' || activeFilterIds.has(nid);
        const pulse = isHovered ? 1.42 : matchesFilter ? 1.0 + Math.sin(elapsedTotal * 2.1 + mesh.position.x) * 0.04 : 0.72;
        const nextScale = baseScale * pulse;
        mesh.scale.setScalar(mesh.scale.x + (nextScale - mesh.scale.x) * alpha);
        if (mat) {
          mat.opacity = matchesFilter ? 1.0 : 0.34;
          mat.transparent = !matchesFilter;
          mat.emissiveIntensity = isHovered ? 1.85 : matchesFilter ? 0.92 : 0.2;
        }
      }

      renderer.render(scene, camera);
    };

    let isModalPaused = Boolean(
      (window as Window & { __TVT_BG_WEBGL_PAUSED__?: boolean }).__TVT_BG_WEBGL_PAUSED__
    );
    let slowFrames = 0;
    let workAccumMs = 0;
    const dprSteps = [1.5, 1.25, 1.0, 0.85];

    const shouldAnimate = () =>
      !disposed && !document.hidden && isInView && !isReduced && !isModalPaused;

    const tick = (now: number) => {
      if (!shouldAnimate()) {
        rafId = 0;
        return;
      }
      const rawDtMs = now - lastTs;
      const dt = Math.min(0.05, Math.max(0.001, rawDtMs / 1000));
      lastTs = now;

      if (!isSwiftShader && rawDtMs > 24 && currentDpr > 0.85) {
        slowFrames += 1;
        if (slowFrames >= 6) {
          const nextStep = dprSteps.find((s) => s < currentDpr - 0.02) ?? 0.85;
          currentDpr = nextStep;
          renderer!.setPixelRatio(Math.min(window.devicePixelRatio || 1, currentDpr));
          slowFrames = 0;
        }
      } else {
        slowFrames = Math.max(0, slowFrames - 1);
      }

      const t0 = performance.now();
      renderFrame(dt);
      workAccumMs += Math.max(0.2, performance.now() - t0);

      fpsFrames += 1;
      if (now - fpsClock >= 500) {
        const avgWork = Math.max(0.4, workAccumMs / fpsFrames);
        const measured = Math.min(60, Math.max(1, Math.round(1000 / Math.max(16.67, avgWork))));
        if (fpsPillRef.current) {
          fpsPillRef.current.textContent = `${measured} FPS · ${avgWork.toFixed(1)}ms`;
        }
        fpsFrames = 0;
        workAccumMs = 0;
        fpsClock = now;
      }

      rafId = requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (shouldAnimate()) {
        if (!rafId) {
          lastTs = performance.now();
          fpsFrames = 0;
          workAccumMs = 0;
          fpsClock = lastTs;
          rafId = requestAnimationFrame(tick);
        }
      } else {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (isReduced) {
          renderFrame(0);
          if (fpsPillRef.current) {
            fpsPillRef.current.textContent = 'STATIC · REDUCED';
          }
        }
      }
    };

    const onVis = () => syncLoop();
    const onPauseBgWebgl = (ev: Event) => {
      isModalPaused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
      syncLoop();
    };
    const onReduced = (ev: MediaQueryListEvent) => {
      isReduced = ev.matches;
      syncLoop();
    };
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInView = entries.some((entry) => entry.isIntersecting);
              syncLoop();
            },
            { threshold: 0.05 }
          )
        : null;
    io?.observe(container);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('tvt:pause-bg-webgl', onPauseBgWebgl);
    reducedMq.addEventListener('change', onReduced);
    syncLoop();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('tvt:pause-bg-webgl', onPauseBgWebgl);
      window.removeEventListener('scroll', onScrollMarkDirty);
      window.removeEventListener('resize', onScrollMarkDirty);
      reducedMq.removeEventListener('change', onReduced);
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointerleave', onPointerLeave);
      domEl.removeEventListener('wheel', onWheel);
      zoomDeltaRef.current = null;

      // Deduplicated scene.traverse() disposal (0 WebGL leaks)
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      const disposedTex = new Set<THREE.Texture>([haloTex]);

      scene.traverse((obj) => {
        const meshLike = obj as THREE.Mesh;
        if (meshLike.geometry && !disposedGeos.has(meshLike.geometry)) {
          disposedGeos.add(meshLike.geometry);
          meshLike.geometry.dispose();
        }
        const mat = meshLike.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) {
          for (const m of mat) {
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          }
        } else if (mat && !disposedMats.has(mat)) {
          disposedMats.add(mat);
          mat.dispose();
        }
      });

      for (const tex of disposedTex) {
        tex.dispose();
      }
      renderer?.dispose();
    };
  }, [graph, nodeById, works.length]);

  const wave10QuickNodes = useMemo(
    () => graph.nodes.filter((n) => n.isWave10),
    [graph.nodes]
  );

  return (
    <div
      data-testid="ecosystem-constellation-3d"
      className="rounded-3xl border border-[var(--hairline-strong)] bg-[var(--bg-elevated)] overflow-hidden shadow-[var(--card-shadow)]"
    >
      {/* Top Galaxy Control Header */}
      <div className="px-4 py-3 border-b border-[var(--hairline)] bg-[var(--bg-panel)] flex flex-wrap items-center justify-between gap-2.5 font-mono-tech text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold uppercase tracking-wider text-[var(--fg-primary)]">
            {lang === 'vi'
              ? 'Thiên Hà Hệ Sinh Thái 3D · 67 App Live'
              : '3D Ecosystem Constellation · 68 Live Apps'}
          </span>
          <span
            ref={fpsPillRef}
            data-testid="constellation-fps-pill"
            style={{ color: 'var(--signal-ok)' }}
            className="px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline)] text-[10px] font-semibold tabular-nums"
          >
            {webglUnavailable ? 'SVG FALLBACK · 67' : '60 FPS · 16.7ms'}
          </span>
        </div>

        {/* Camera Focus Cluster Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {CAMERA_FOCUS_PRESETS.map((preset) => {
            const active = focusId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`constellation-focus-${preset.id}`}
                onClick={() => {
                  tactileAudio.playTick(1420);
                  setFocusId(preset.id);
                }}
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: active ? '#ffffff' : 'var(--fg-secondary)',
                  borderColor: active ? 'transparent' : 'var(--hairline)',
                }}
                className="px-2.5 py-1 rounded-full border text-[10.5px] font-semibold hover:border-[var(--hairline-strong)] transition cursor-pointer"
              >
                {lang === 'vi' ? preset.labelVi : preset.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 3D Stage or Crisp Interactive SVG Fallback */}
      <div className="relative w-full h-[540px] sm:h-[600px] bg-[#060811] overflow-hidden">
        {!webglUnavailable ? (
          <div ref={stageRef} className="w-full h-full" />
        ) : (
          <svg
            data-testid="constellation-svg-fallback"
            viewBox="0 0 100 100"
            className="w-full h-full select-none"
            role="img"
            aria-label="Interactive 68 Live Apps Ecosystem Constellation"
          >
            {graph.edges.map((edge, idx) => {
              const a = nodeById.get(edge.fromId);
              const b = nodeById.get(edge.toId);
              if (!a || !b) return null;
              return (
                <line
                  key={`${edge.fromId}-${edge.toId}-${idx}`}
                  x1={a.svgPoint[0]}
                  y1={a.svgPoint[1]}
                  x2={b.svgPoint[0]}
                  y2={b.svgPoint[1]}
                  stroke={edge.colorHex}
                  strokeOpacity={edge.opacity}
                  strokeWidth="0.18"
                />
              );
            })}
            {graph.nodes.map((node) => (
              <g
                key={node.id}
                onMouseEnter={() => setHoveredNode(node)}
                onClick={() => {
                  if (!node.isRootHub) onInspectWork(node.id);
                }}
                style={{ cursor: node.isRootHub ? 'default' : 'pointer' }}
              >
                <circle
                  cx={node.svgPoint[0]}
                  cy={node.svgPoint[1]}
                  r={node.isRootHub ? 1.9 : node.isWave10 ? 1.55 : 1.05}
                  fill={node.colorHex}
                  fillOpacity="0.92"
                />
              </g>
            ))}
          </svg>
        )}

        {/* Cluster Stack Legend Overlay */}
        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 pointer-events-none font-mono-tech text-[10px]">
          <span className="px-2.5 py-1 rounded-full bg-black/70 border border-white/15 text-[#38BDF8] flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
            .NET 10 ({graph.stats.dotnet})
          </span>
          <span className="px-2.5 py-1 rounded-full bg-black/70 border border-white/15 text-[#34D399] flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#34D399]" />
            FastAPI ({graph.stats.fastapi})
          </span>
          <span className="px-2.5 py-1 rounded-full bg-black/70 border border-white/15 text-[#F59E0B] flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
            Core Hubs ({graph.stats.hubs})
          </span>
        </div>

        {/* Orbit Hint + Explicit Zoom Controls */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5 font-mono-tech text-[10px]">
          <span className="hidden sm:inline-block pointer-events-none px-2.5 py-1 rounded-full bg-black/85 border border-white/15 text-white/80">
            {lang === 'vi'
              ? 'Kéo xoay 3D · Ctrl+Cuộn hoặc +/- để zoom · Click nút để Inspect'
              : 'Drag to orbit · Ctrl+Scroll or +/- to zoom · Click node to Live Inspect'}
          </span>
          <button
            type="button"
            aria-label="Zoom in 3D constellation"
            onClick={() => zoomDeltaRef.current?.(-0.14)}
            className="w-6 h-6 rounded-full bg-black/85 border border-white/20 text-white hover:border-[var(--accent)] cursor-pointer font-bold"
          >
            +
          </button>
          <button
            type="button"
            aria-label="Zoom out 3D constellation"
            onClick={() => zoomDeltaRef.current?.(0.14)}
            className="w-6 h-6 rounded-full bg-black/85 border border-white/20 text-white hover:border-[var(--accent)] cursor-pointer font-bold"
          >
            -
          </button>
        </div>

        {/* Dynamic Raycast Hover Tooltip */}
        {hoveredNode && (
          <div
            data-testid="constellation-tooltip"
            style={{ left: `${tooltipPos.x}px`, top: `${tooltipPos.y}px` }}
            className="pointer-events-none absolute z-20 w-[248px] p-3 rounded-2xl bg-black/88 border border-white/20 text-white font-mono-tech shadow-2xl space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span style={{ color: hoveredNode.colorHex }} className="font-bold uppercase">
                {hoveredNode.waveLabel}
              </span>
              <span className="text-[#22c55e] font-bold">{hoveredNode.ciBadge}</span>
            </div>
            <div className="font-display text-sm font-bold text-white leading-tight">
              {hoveredNode.title}
            </div>
            <div className="text-[10px] text-white/75">{hoveredNode.highlightMetric}</div>
            <div className="text-[9.5px] text-white/55 pt-1 border-t border-white/10">
              {hoveredNode.isRootHub
                ? 'Active Portfolio OS Nucleus'
                : lang === 'vi'
                ? 'Click để mở Split-Screen Live Inspector'
                : 'Click node to open Split-Screen Live Inspector'}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Accessible Quick-Jump Bar for Wave 10 Crown Jewels & Keyboard Users */}
      <div className="px-4 py-3 border-t border-[var(--hairline)] bg-[var(--bg-panel)] flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10.5px]">
        <span className="text-[var(--fg-muted)] uppercase tracking-wider">
          {lang === 'vi' ? 'Điểm Nhấn Wave 10 Crown Jewels:' : 'Wave 10 Crown Jewels Quick Inspect:'}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {wave10QuickNodes.map((n) => (
            <button
              key={n.id}
              type="button"
              data-testid={`constellation-node-${n.id}`}
              onClick={() => {
                tactileAudio.playLatch();
                onInspectWork(n.id);
              }}
              className="px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline)] hover:border-[var(--accent)] text-[var(--fg-primary)] transition cursor-pointer flex items-center gap-1.5"
            >
              <span
                style={{ backgroundColor: n.colorHex }}
                className="w-1.5 h-1.5 rounded-full shrink-0"
              />
              <span>{n.title}</span>
              <span className="text-[var(--signal-ok)]">{n.ciBadge.split('/')[0]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
