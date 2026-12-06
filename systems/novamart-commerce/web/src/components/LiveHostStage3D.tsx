import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Lang, MarketplaceProduct, ProductColorway } from '../engine/types';
import { buildLiveStudioWithHost, type LiveHostRig } from '../graphics/liveStudioHostBuilder';
import { buildSculptedProduct, type ProductSculptRig } from '../graphics/productSculptBuilder';
import { StudioStageRuntime } from '../graphics/studioStageRuntime';

export type LiveCamAngle = 'host-wide' | 'product-closeup' | 'studio-angle';

interface LiveHostStage3DProps {
  readonly product: MarketplaceProduct;
  readonly colorway: ProductColorway;
  readonly lang: Lang;
  readonly viewerCount: number;
  readonly hostPitchLine: string;
  readonly onSelectColorway: (cw: ProductColorway) => void;
}

const CAM_POSES: Record<LiveCamAngle, { pos: [number, number, number]; target: [number, number, number] }> = {
  'host-wide': { pos: [0.04, 0.64, 4.38], target: [0.02, 0.34, -0.14] },
  'product-closeup': { pos: [0.74, 0.28, 2.25], target: [0.54, 0.02, 0.48] },
  'studio-angle': { pos: [2.05, 1.02, 3.85], target: [-0.08, 0.36, -0.25] },
};

export function LiveHostStage3D({
  product,
  colorway,
  lang,
  viewerCount,
  hostPitchLine,
  onSelectColorway,
}: LiveHostStage3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [camAngle, setCamAngle] = useState<LiveCamAngle>('host-wide');
  const [fps, setFps] = useState(60);

  const stateRef = useRef({
    model3d: product.model3d,
    primaryHex: colorway.primaryHex,
    accentHex: colorway.accentHex,
    surfaceHex: colorway.surfaceHex,
    camAngle: 'host-wide' as LiveCamAngle,
    orbitYawOffset: 0,
    dragging: false,
    lastX: 0,
  });

  stateRef.current.primaryHex = colorway.primaryHex;
  stateRef.current.accentHex = colorway.accentHex;
  stateRef.current.surfaceHex = colorway.surfaceHex;
  stateRef.current.camAngle = camAngle;

  const rebuildProductRef = useRef<(() => void) | null>(null);
  const tintProductRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1B152B');
    scene.fog = new THREE.FogExp2('#1B152B', 0.055);

    const camera = new THREE.PerspectiveCamera(42, 9 / 14, 0.1, 40);
    camera.position.set(...CAM_POSES['host-wide'].pos);

    const runtime = new StudioStageRuntime({
      container,
      scene,
      camera,
      swiftshaderMaxDpr: 0.6,
      swiftshaderMinFrameIntervalMs: 160,
      onFpsUpdate: (f) => setFps(f),
    });

    const segScale = runtime.activeTier === 'high-gpu' ? 1.0 : 0.65;

    // Broadcast Studio Lighting (0 PointLights — 3 Directional + Hemisphere)
    const hemi = new THREE.HemisphereLight('#FFF7ED', '#2E1F47', 1.35);
    scene.add(hemi);

    const ringKey = new THREE.DirectionalLight('#FFF9F2', 2.25);
    ringKey.position.set(-1.6, 2.8, 3.8);
    ringKey.castShadow = true;
    ringKey.shadow.mapSize.set(runtime.tierProfile.shadowMapSize, runtime.tierProfile.shadowMapSize);
    ringKey.shadow.bias = -0.0004;
    scene.add(ringKey);

    const rimPink = new THREE.DirectionalLight('#FE2C55', 1.15);
    rimPink.position.set(3.2, 2.4, -1.8);
    scene.add(rimPink);

    const rimCyan = new THREE.DirectionalLight('#38BDF8', 0.85);
    rimCyan.position.set(-3.4, 1.8, -1.5);
    scene.add(rimCyan);

    const studioRig: LiveHostRig = buildLiveStudioWithHost(scene, segScale);
    let prodRig: ProductSculptRig | null = null;

    const mountProduct = () => {
      if (prodRig) {
        studioRig.productStandMount.remove(prodRig.root);
        prodRig.disposeTextures();
        prodRig.root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) m.dispose();
          }
        });
      }
      prodRig = buildSculptedProduct(
        stateRef.current.model3d,
        {
          primaryHex: stateRef.current.primaryHex,
          accentHex: stateRef.current.accentHex,
          surfaceHex: stateRef.current.surfaceHex,
        },
        segScale,
      );
      studioRig.productStandMount.add(prodRig.root);
      runtime.invalidateShadows();
    };

    const applyTint = () => {
      if (!prodRig) return;
      for (const m of prodRig.primaryMaterials) m.color.set(stateRef.current.primaryHex);
      for (const m of prodRig.accentMaterials) {
        m.color.set(stateRef.current.accentHex);
        m.emissive.set(stateRef.current.accentHex);
      }
      for (const m of prodRig.surfaceMaterials) m.color.set(stateRef.current.surfaceHex);
    };

    mountProduct();
    applyTint();
    rebuildProductRef.current = mountProduct;
    tintProductRef.current = applyTint;

    const dom = runtime.renderer.domElement;
    const onDown = (e: PointerEvent) => {
      stateRef.current.dragging = true;
      stateRef.current.lastX = e.clientX;
      dom.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!stateRef.current.dragging) return;
      const dx = e.clientX - stateRef.current.lastX;
      stateRef.current.lastX = e.clientX;
      stateRef.current.orbitYawOffset = Math.max(-0.55, Math.min(0.55, stateRef.current.orbitYawOffset + dx * 0.005));
    };
    const onUp = (e: PointerEvent) => {
      stateRef.current.dragging = false;
      try {
        dom.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);

    const curPos = new THREE.Vector3(...CAM_POSES['host-wide'].pos);
    const curTarget = new THREE.Vector3(...CAM_POSES['host-wide'].target);
    const goalPos = new THREE.Vector3();
    const goalTarget = new THREE.Vector3();

    runtime.start((dt, elapsed) => {
      // Natural lively MC host animation (head nods, expressive gestures toward product, blinking, lip sync)
      studioRig.headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.14 + 0.08;
      studioRig.headGroup.rotation.x = Math.sin(elapsed * 2.1) * 0.045;
      studioRig.headGroup.rotation.z = Math.sin(elapsed * 0.8) * 0.04;

      // Expressive talking lips cadence
      const speechPulse = 0.55 + Math.abs(Math.sin(elapsed * 7.8) * Math.cos(elapsed * 3.1)) * 1.35;
      studioRig.mouthMesh.scale.set(1, speechPulse, 1);

      // Realistic periodic blinking every ~3.4s
      const blinkCycle = elapsed % 3.4;
      const blinkAmt = blinkCycle > 3.24 ? Math.sin(((blinkCycle - 3.24) / 0.16) * Math.PI) : 0;
      for (const lid of studioRig.eyelids) {
        lid.scale.y = 0.05 + blinkAmt * 0.92;
      }

      // Left arm enthusiastic welcome wave; Right arm gesturing directly to live 3D product!
      studioRig.leftArm.rotation.x = Math.sin(elapsed * 2.2) * 0.16 - 0.06;
      studioRig.leftArm.rotation.z = Math.sin(elapsed * 1.6) * 0.08;
      studioRig.rightArm.rotation.x = Math.sin(elapsed * 2.5 + 1.2) * 0.18 - 0.14;
      studioRig.rightArm.rotation.y = -0.22 + Math.sin(elapsed * 1.4) * 0.08;

      // Rotating live product on desk stand
      if (prodRig) {
        studioRig.productStandMount.rotation.y = elapsed * 0.85;
        studioRig.productStandMount.position.y = 0.52 + Math.sin(elapsed * 2.4) * 0.03;
      }

      // Smooth camera transition between Host / Close-Up / Studio Wide angles
      const pose = CAM_POSES[stateRef.current.camAngle];
      const aspectBoost = camera.aspect < 0.78 ? 0.78 / Math.max(0.55, camera.aspect) : 1.0;
      goalPos.set(
        pose.pos[0] + stateRef.current.orbitYawOffset * 1.8,
        pose.pos[1],
        pose.pos[2] * aspectBoost,
      );
      goalTarget.set(...pose.target);

      const lerpAlpha = Math.min(1, dt * 5.2);
      curPos.lerp(goalPos, lerpAlpha);
      curTarget.lerp(goalTarget, lerpAlpha);
      camera.position.copy(curPos);
      camera.lookAt(curTarget);
    });

    return () => {
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      prodRig?.disposeTextures();
      studioRig.disposeTextures();
      runtime.dispose();
    };
  }, []);

  useEffect(() => {
    if (stateRef.current.model3d !== product.model3d) {
      stateRef.current.model3d = product.model3d;
      rebuildProductRef.current?.();
    }
    tintProductRef.current?.();
  }, [product.model3d, colorway.primaryHex, colorway.accentHex, colorway.surfaceHex]);

  return (
    <div className="nm-stage-shell nm-stage-live nm-stage-dark">
      <div ref={hostRef} className="nm-stage-canvas" aria-label="Live Host Studio 3D" />

      {/* Top Live Stream Overlay */}
      <div className="nm-stage-hud-top">
        <div className="nm-stage-badges">
          <span className="nm-live-pill">
            <span className="nm-live-dot" />
            LIVE · {(viewerCount / 1000).toFixed(1)}K
          </span>
          <span className="nm-3d-pill">MC BẢO TRÂM · {fps} FPS</span>
        </div>

        <div className="nm-stage-controls">
          <div className="nm-light-group">
            {(
              [
                { id: 'host-wide', vi: 'MC + SP', en: 'Host' },
                { id: 'product-closeup', vi: 'Cận 3D', en: '3D Zoom' },
                { id: 'studio-angle', vi: 'Studio', en: 'Wide' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                className={`nm-chip-btn ${camAngle === btn.id ? 'active' : ''}`}
                onClick={() => setCamAngle(btn.id)}
              >
                {btn[lang]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live MC Subtitle + Color Swatches */}
      <div className="nm-live-subtitle-wrap">
        <div className="nm-live-subtitle">
          <span className="nm-live-sub-tag">MC LIVE</span>
          <span>“{hostPitchLine}”</span>
        </div>
        <div className="nm-swatches" role="group" aria-label="Live colorway selector">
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
      </div>
    </div>
  );
}
