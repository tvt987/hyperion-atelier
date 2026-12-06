import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Lang, MarketplaceProduct, ProductColorway } from '../engine/types';
import { buildSculptedProduct, buildStudioPedestal, type ProductSculptRig } from '../graphics/productSculptBuilder';
import { StudioStageRuntime, type RenderTier } from '../graphics/studioStageRuntime';

export type LightingPreset = 'daylight' | 'golden' | 'neon-live';

interface ProductStage3DProps {
  readonly product: MarketplaceProduct;
  readonly colorway: ProductColorway;
  readonly lang: Lang;
  readonly exploded: boolean;
  readonly lighting: LightingPreset;
  readonly compact?: boolean;
  readonly liveOverlay?: boolean;
  readonly viewerCount?: number;
  readonly onSelectColorway?: (cw: ProductColorway) => void;
  readonly onToggleExplode?: () => void;
  readonly onChangeLighting?: (preset: LightingPreset) => void;
}

const LIGHTING_CFG: Record<
  LightingPreset,
  { bg: string; fog: string; key: string; keyInt: number; fill: string; rim: string; floor: string }
> = {
  daylight: {
    bg: '#FAF7F2',
    fog: '#FAF7F2',
    key: '#FFF8F0',
    keyInt: 2.35,
    fill: '#E0F2FE',
    rim: '#FDBA74',
    floor: '#F3EFEA',
  },
  golden: {
    bg: '#FFF4E6',
    fog: '#FFF4E6',
    key: '#FFD599',
    keyInt: 2.55,
    fill: '#FED7AA',
    rim: '#FB7185',
    floor: '#F5E6D3',
  },
  'neon-live': {
    bg: '#131624',
    fog: '#131624',
    key: '#F8FAFC',
    keyInt: 2.15,
    fill: '#38BDF8',
    rim: '#FE2C55',
    floor: '#1B2033',
  },
};

export function ProductStage3D({
  product,
  colorway,
  lang,
  exploded,
  lighting,
  compact = false,
  liveOverlay = false,
  viewerCount = 12480,
  onSelectColorway,
  onToggleExplode,
  onChangeLighting,
}: ProductStage3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fps, setFps] = useState(60);
  const [tier, setTier] = useState<RenderTier>('high-gpu');

  const stateRef = useRef({
    model3d: product.model3d,
    primaryHex: colorway.primaryHex,
    accentHex: colorway.accentHex,
    surfaceHex: colorway.surfaceHex,
    exploded,
    lighting,
    yaw: 0.45,
    pitch: 0.24,
    zoom: liveOverlay ? 6.15 : compact ? 5.3 : 5.15,
    dragging: false,
    lastX: 0,
    lastY: 0,
    explodeBlend: 0,
  });

  stateRef.current.primaryHex = colorway.primaryHex;
  stateRef.current.accentHex = colorway.accentHex;
  stateRef.current.surfaceHex = colorway.surfaceHex;
  stateRef.current.exploded = exploded;
  stateRef.current.lighting = lighting;

  const rebuildRef = useRef<(() => void) | null>(null);
  const tintRef = useRef<(() => void) | null>(null);
  const lightRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const cfg0 = LIGHTING_CFG[stateRef.current.lighting];
    scene.background = new THREE.Color(cfg0.bg);
    scene.fog = new THREE.FogExp2(cfg0.fog, 0.042);

    const camera = new THREE.PerspectiveCamera(38, 16 / 10, 0.1, 60);
    camera.position.set(2.2, 1.1, 3.6);

    const runtime = new StudioStageRuntime({
      container,
      scene,
      camera,
      swiftshaderMaxDpr: 0.62,
      swiftshaderMinFrameIntervalMs: 155,
      onFpsUpdate: (f, t) => {
        setFps(f);
        setTier(t);
      },
    });

    const segScale = runtime.activeTier === 'high-gpu' ? 1.0 : 0.65;

    // 3-Point Architectural Lighting Rig (Zero PointLights!)
    const hemi = new THREE.HemisphereLight('#FFFFFF', '#E2D9CE', 1.25);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(cfg0.key, cfg0.keyInt);
    keyLight.position.set(4.5, 6.2, 5.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(runtime.tierProfile.shadowMapSize, runtime.tierProfile.shadowMapSize);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -3.4;
    keyLight.shadow.camera.right = 3.4;
    keyLight.shadow.camera.top = 3.4;
    keyLight.shadow.camera.bottom = -3.4;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(cfg0.rim, 1.1);
    rimLight.position.set(-4.8, 3.4, -3.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(cfg0.fill, 0.72);
    fillLight.position.set(-3.2, 1.5, 4.2);
    scene.add(fillLight);

    const { pedestalRing, floorMat } = buildStudioPedestal(scene, segScale);

    const productSlot = new THREE.Group();
    scene.add(productSlot);
    let rig: ProductSculptRig | null = null;

    const mountProduct = () => {
      if (rig) {
        productSlot.remove(rig.root);
        rig.disposeTextures();
        rig.root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) m.dispose();
          }
        });
      }
      rig = buildSculptedProduct(
        stateRef.current.model3d,
        {
          primaryHex: stateRef.current.primaryHex,
          accentHex: stateRef.current.accentHex,
          surfaceHex: stateRef.current.surfaceHex,
        },
        segScale,
      );
      productSlot.add(rig.root);
      runtime.invalidateShadows();
    };

    const applyTint = () => {
      if (!rig) return;
      for (const m of rig.primaryMaterials) m.color.set(stateRef.current.primaryHex);
      for (const m of rig.accentMaterials) {
        m.color.set(stateRef.current.accentHex);
        m.emissive.set(stateRef.current.accentHex);
      }
      for (const m of rig.surfaceMaterials) m.color.set(stateRef.current.surfaceHex);
      (pedestalRing.material as THREE.MeshStandardMaterial).color.set(stateRef.current.accentHex);
      (pedestalRing.material as THREE.MeshStandardMaterial).emissive.set(stateRef.current.accentHex);
    };

    const applyLighting = () => {
      const c = LIGHTING_CFG[stateRef.current.lighting];
      scene.background = new THREE.Color(c.bg);
      scene.fog = new THREE.FogExp2(c.fog, 0.042);
      keyLight.color.set(c.key);
      keyLight.intensity = c.keyInt;
      fillLight.color.set(c.fill);
      rimLight.color.set(c.rim);
      floorMat.color.set(c.floor);
      hemi.intensity = stateRef.current.lighting === 'neon-live' ? 0.78 : 1.25;
      runtime.invalidateShadows();
    };

    mountProduct();
    applyTint();
    applyLighting();
    rebuildRef.current = mountProduct;
    tintRef.current = applyTint;
    lightRef.current = applyLighting;

    const dom = runtime.renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      stateRef.current.dragging = true;
      stateRef.current.lastX = e.clientX;
      stateRef.current.lastY = e.clientY;
      dom.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!stateRef.current.dragging) return;
      const dx = e.clientX - stateRef.current.lastX;
      const dy = e.clientY - stateRef.current.lastY;
      stateRef.current.lastX = e.clientX;
      stateRef.current.lastY = e.clientY;
      stateRef.current.yaw += dx * 0.008;
      stateRef.current.pitch = Math.max(-0.22, Math.min(0.88, stateRef.current.pitch + dy * 0.006));
    };
    const onPointerUp = (e: PointerEvent) => {
      stateRef.current.dragging = false;
      try {
        dom.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);

    runtime.start((dt, elapsed) => {
      if (!stateRef.current.dragging) {
        stateRef.current.yaw += dt * 0.42;
      }
      const st = stateRef.current;
      const targetExplode = st.exploded ? 1 : 0;
      st.explodeBlend += (targetExplode - st.explodeBlend) * Math.min(1, dt * 6.5);

      if (rig) {
        productSlot.rotation.y = st.yaw;
        productSlot.position.y = Math.sin(elapsed * 2.0) * 0.065;
        for (const p of rig.explodeParts) {
          p.mesh.position.set(
            p.basePos.x + p.offset.x * st.explodeBlend,
            p.basePos.y + p.offset.y * st.explodeBlend,
            p.basePos.z + p.offset.z * st.explodeBlend,
          );
        }
        const pulse = 1 + Math.sin(elapsed * 3.2) * 0.035;
        for (const ring of rig.pulseRings) {
          ring.scale.setScalar(pulse);
        }
      }

      const aspectScale = camera.aspect < 1.15 ? 1.15 / Math.max(0.62, camera.aspect) : 1.0;
      const r = st.zoom * aspectScale;
      const cy = Math.sin(st.pitch) * r + 0.28;
      const horiz = Math.cos(st.pitch) * r;
      camera.position.set(Math.sin(0.24) * horiz, cy, Math.cos(0.24) * horiz);
      camera.lookAt(0, -0.06, 0);
    });

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      rig?.disposeTextures();
      runtime.dispose();
    };
  }, [compact]);

  useEffect(() => {
    if (stateRef.current.model3d !== product.model3d) {
      stateRef.current.model3d = product.model3d;
      rebuildRef.current?.();
    }
    tintRef.current?.();
  }, [product.model3d, colorway.primaryHex, colorway.accentHex, colorway.surfaceHex]);

  useEffect(() => {
    lightRef.current?.();
  }, [lighting]);

  const isDarkStage = lighting === 'neon-live';

  return (
    <div
      className={`nm-stage-shell ${compact ? 'nm-stage-compact' : ''} ${liveOverlay ? 'nm-stage-live' : ''} ${
        isDarkStage ? 'nm-stage-dark' : ''
      }`}
    >
      <div ref={hostRef} className="nm-stage-canvas" aria-label={product.name[lang]} />

      {/* Top HUD Bar */}
      <div className="nm-stage-hud-top">
        <div className="nm-stage-badges">
          {liveOverlay ? (
            <span className="nm-live-pill">
              <span className="nm-live-dot" />
              LIVE · {(viewerCount / 1000).toFixed(1)}K
            </span>
          ) : (
            <span className="nm-3d-pill">
              3D PBR STUDIO · {fps} FPS {tier === 'balanced-swiftshader' ? '· SW' : ''}
            </span>
          )}
          <span className="nm-hint-pill">
            {lang === 'vi' ? 'Kéo xoay 360°' : 'Drag 360°'}
          </span>
        </div>

        <div className="nm-stage-controls">
          {onChangeLighting && (
            <div className="nm-light-group">
              {(['daylight', 'golden', 'neon-live'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`nm-chip-btn ${lighting === preset ? 'active' : ''}`}
                  onClick={() => onChangeLighting(preset)}
                >
                  {preset === 'daylight'
                    ? lang === 'vi' ? 'Sáng' : 'Day'
                    : preset === 'golden'
                      ? lang === 'vi' ? 'Ấm' : 'Warm'
                      : 'Live'}
                </button>
              ))}
            </div>
          )}
          {onToggleExplode && (
            <button
              type="button"
              className={`nm-chip-btn ${exploded ? 'active' : ''}`}
              onClick={onToggleExplode}
            >
              {lang === 'vi' ? (exploded ? 'Gom Khối' : 'Tách Lớp 3D') : exploded ? 'Assemble' : 'Explode 3D'}
            </button>
          )}
        </div>
      </div>

      {/* Bottom Swatch & Product Tag */}
      <div className="nm-stage-hud-bottom">
        <div className="nm-stage-caption">
          <span className="nm-stage-name">{product.shortName[lang]}</span>
          <span className="nm-stage-cw">{colorway.name[lang]}</span>
        </div>
        {onSelectColorway && (
          <div className="nm-swatches" role="group" aria-label="Color variants">
            {product.colorways.map((cw) => (
              <button
                key={cw.id}
                type="button"
                title={cw.name[lang]}
                className={`nm-swatch ${cw.id === colorway.id ? 'active' : ''}`}
                style={{ background: `linear-gradient(135deg, ${cw.primaryHex} 55%, ${cw.accentHex} 100%)` }}
                onClick={() => onSelectColorway(cw)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
