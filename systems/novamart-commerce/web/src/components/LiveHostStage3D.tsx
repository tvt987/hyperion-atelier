import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Lang, MarketplaceProduct, ProductColorway } from '../engine/types';
import { getDiscountPercent } from '../engine/marketplaceEngine';
import type { DanmakuItem } from '../engines/danmakuEngine';
import {
  LIVE_SHOW_BEATS,
  buildDirectorPitchLine,
  getShowBeatSpec,
  type LiveCamAngle,
  type LiveShowBeatId,
} from '../engines/liveShowDirector';
import { buildLiveStudioWithHost, type LiveHostRig } from '../graphics/liveStudioHostBuilder';
import { buildSculptedProduct, type ProductSculptRig } from '../graphics/productSculptBuilder';
import { StudioStageRuntime } from '../graphics/studioStageRuntime';
import { LiveDanmakuOverlay } from './LiveDanmakuOverlay';
import { IconDanmaku, IconSoundOff, IconSoundOn } from './StudioIcons';

export type { LiveCamAngle };

interface LiveHostStage3DProps {
  readonly product: MarketplaceProduct;
  readonly colorway: ProductColorway;
  readonly lang: Lang;
  readonly viewerCount: number;
  readonly hostPitchLine?: string;
  readonly variant?: 'vertical' | 'hero';
  readonly activeBeat: LiveShowBeatId;
  readonly autoCycle: boolean;
  readonly pickupTriggerSeq: number;
  readonly danmakuItems: readonly DanmakuItem[];
  readonly danmakuEnabled: boolean;
  readonly soundEnabled: boolean;
  readonly onSelectBeat: (beat: LiveShowBeatId) => void;
  readonly onToggleAutoCycle: () => void;
  readonly onToggleDanmaku: () => void;
  readonly onToggleSound: () => void;
  readonly onSelectColorway: (cw: ProductColorway) => void;
}

const CAM_POSES_VERTICAL: Record<LiveCamAngle, { pos: [number, number, number]; target: [number, number, number] }> = {
  'host-wide': { pos: [0.08, 0.52, 4.65], target: [0.02, 0.24, -0.06] },
  'product-closeup': { pos: [0.24, 0.42, 3.55], target: [0.08, 0.24, 0.08] },
  'studio-angle': { pos: [1.95, 0.92, 4.1], target: [-0.04, 0.26, -0.15] },
};

const CAM_POSES_HERO: Record<LiveCamAngle, { pos: [number, number, number]; target: [number, number, number] }> = {
  'host-wide': { pos: [0.08, 0.48, 4.28], target: [0.04, 0.22, -0.02] },
  'product-closeup': { pos: [0.24, 0.38, 3.28], target: [0.08, 0.22, 0.08] },
  'studio-angle': { pos: [1.82, 0.84, 3.85], target: [-0.02, 0.24, -0.12] },
};

export function LiveHostStage3D({
  product,
  colorway,
  lang,
  viewerCount,
  hostPitchLine,
  variant = 'vertical',
  activeBeat,
  autoCycle,
  pickupTriggerSeq,
  danmakuItems,
  danmakuEnabled,
  soundEnabled,
  onSelectBeat,
  onToggleAutoCycle,
  onToggleDanmaku,
  onToggleSound,
  onSelectColorway,
}: LiveHostStage3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [camOverride, setCamOverride] = useState<LiveCamAngle | null>(null);
  const [fps, setFps] = useState(60);

  const beatSpec = getShowBeatSpec(activeBeat);
  const effectiveCamAngle: LiveCamAngle = camOverride ?? beatSpec.camAngle;

  const stateRef = useRef({
    model3d: product.model3d,
    primaryHex: colorway.primaryHex,
    accentHex: colorway.accentHex,
    surfaceHex: colorway.surfaceHex,
    camAngle: effectiveCamAngle,
    beatId: activeBeat,
    variant,
    pickupPulseSec: 0,
    pickupBlendCur: 0,
    hostYawCur: 0.14,
    haloSweepPhase: 0,
    orbitYawOffset: 0,
    dragging: false,
    lastX: 0,
  });

  stateRef.current.primaryHex = colorway.primaryHex;
  stateRef.current.accentHex = colorway.accentHex;
  stateRef.current.surfaceHex = colorway.surfaceHex;
  stateRef.current.camAngle = effectiveCamAngle;
  stateRef.current.beatId = activeBeat;
  stateRef.current.variant = variant;

  const rebuildProductRef = useRef<(() => void) | null>(null);
  const tintProductRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setCamOverride(null);
  }, [activeBeat]);

  useEffect(() => {
    if (pickupTriggerSeq > 0) {
      stateRef.current.pickupPulseSec = 3.8;
    }
  }, [pickupTriggerSeq]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1B152B');
    scene.fog = new THREE.FogExp2('#1B152B', 0.052);

    const camera = new THREE.PerspectiveCamera(variant === 'hero' ? 40 : 42, variant === 'hero' ? 16 / 10 : 9 / 14, 0.1, 40);
    const initPoses = variant === 'hero' ? CAM_POSES_HERO : CAM_POSES_VERTICAL;
    camera.position.set(...initPoses['host-wide'].pos);

    const runtime = new StudioStageRuntime({
      container,
      scene,
      camera,
      swiftshaderMaxDpr: 0.62,
      swiftshaderMinFrameIntervalMs: 155,
      onFpsUpdate: (f) => setFps(f),
    });

    const segScale = runtime.activeTier === 'high-gpu' ? 1.0 : 0.65;

    // Broadcast Studio Lighting (0 PointLights — 3 Directional + Hemisphere)
    const hemi = new THREE.HemisphereLight('#FFF7ED', '#2E1F47', 1.38);
    scene.add(hemi);

    const ringKey = new THREE.DirectionalLight('#FFF9F2', 2.3);
    ringKey.position.set(-1.6, 2.8, 3.8);
    ringKey.castShadow = true;
    ringKey.shadow.mapSize.set(runtime.tierProfile.shadowMapSize, runtime.tierProfile.shadowMapSize);
    ringKey.shadow.bias = -0.0004;
    scene.add(ringKey);

    const rimPink = new THREE.DirectionalLight('#FE2C55', 1.15);
    rimPink.position.set(3.2, 2.4, -1.8);
    scene.add(rimPink);

    const rimCyan = new THREE.DirectionalLight('#38BDF8', 0.88);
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

    // Pre-allocated scratch vectors & colors (zero per-frame GC allocations!)
    const curPos = new THREE.Vector3(...initPoses['host-wide'].pos);
    const curTarget = new THREE.Vector3(...initPoses['host-wide'].target);
    const goalPos = new THREE.Vector3();
    const goalTarget = new THREE.Vector3();
    const tmpHandWorld = new THREE.Vector3();
    const tmpPlinthPos = new THREE.Vector3();
    const tmpHaloColor = new THREE.Color('#F59E0B');
    const curHaloColor = new THREE.Color('#F59E0B');

    runtime.start((dt, elapsed) => {
      const st = stateRef.current;
      const spec = getShowBeatSpec(st.beatId);

      // Decay SKU-switch pickup pulse smoothly
      if (st.pickupPulseSec > 0) {
        st.pickupPulseSec = Math.max(0, st.pickupPulseSec - dt);
      }
      const pulseLift = st.pickupPulseSec > 0 ? Math.min(1, st.pickupPulseSec / 0.85) : 0;
      const targetPickup = Math.max(spec.pickupBlend, pulseLift * 0.96);

      const blendStep = Math.min(1, dt * 4.4);
      st.pickupBlendCur += (targetPickup - st.pickupBlendCur) * blendStep;
      const pickup = st.pickupBlendCur;
      const smoothPickup = pickup * pickup * (3 - 2 * pickup);

      // 1. MC Bao Tram upper-body turn toward plinth during pickup, then slight turn toward camera
      const targetHostYaw = spec.mcTurnToPlinth + Math.sin(smoothPickup * Math.PI) * 0.16;
      st.hostYawCur += (targetHostYaw - st.hostYawCur) * Math.min(1, dt * 4.6);
      studioRig.hostGroup.rotation.y = st.hostYawCur;

      // Subtle natural breathing & enthusiastic forward lean while presenting
      studioRig.torsoGroup.position.y = Math.sin(elapsed * 2.1) * 0.012;
      studioRig.torsoGroup.rotation.x = smoothPickup * 0.055;

      // 2. Expressive head nods, smiling gaze & periodic blinking
      studioRig.headGroup.rotation.y =
        Math.sin(elapsed * 1.15) * 0.12 + 0.08 - st.hostYawCur * 0.55;
      studioRig.headGroup.rotation.x = Math.sin(elapsed * 2.15) * 0.042 - smoothPickup * 0.03;
      studioRig.headGroup.rotation.z = Math.sin(elapsed * 0.85) * 0.036;

      const speechPulse =
        0.55 + Math.abs(Math.sin(elapsed * 7.6 * spec.speechEnergy) * Math.cos(elapsed * 3.1)) * (1.28 * spec.speechEnergy);
      studioRig.mouthMesh.scale.set(1, Math.min(2.2, speechPulse), 1);

      const blinkCycle = elapsed % 3.4;
      const blinkAmt = blinkCycle > 3.24 ? Math.sin(((blinkCycle - 3.24) / 0.16) * Math.PI) : 0;
      for (const lid of studioRig.eyelids) {
        lid.scale.y = 0.05 + blinkAmt * 0.92;
      }

      // 3. Dual-arm choreography: Right arm reaches plinth & lifts active 3D product silhouette in palm!
      studioRig.leftArm.rotation.x =
        Math.sin(elapsed * 2.2) * 0.15 - 0.06 - smoothPickup * 0.24;
      studioRig.leftArm.rotation.y = smoothPickup * 0.28;
      studioRig.leftArm.rotation.z = Math.sin(elapsed * 1.6) * 0.07 + smoothPickup * 0.14;

      studioRig.rightArm.rotation.x =
        -0.12 - smoothPickup * 0.56 + Math.sin(elapsed * 2.4 + 1.0) * (0.14 * (1 - smoothPickup * 0.5));
      studioRig.rightArm.rotation.y =
        -0.22 + smoothPickup * 0.24 + Math.sin(elapsed * 1.5) * 0.06;
      studioRig.rightArm.rotation.z = -smoothPickup * 0.1;

      // Update matrices once so rightHandAnchor world position is exact this frame
      studioRig.hostGroup.updateMatrixWorld(true);
      studioRig.rightHandAnchor.getWorldPosition(tmpHandWorld);
      tmpHandWorld.x += 0.16;
      tmpHandWorld.y += 0.16;
      tmpHandWorld.z += 0.14;

      // 4. Smoothly interpolate 3D product from turntable plinth into MC Bao Tram's lifted hand
      tmpPlinthPos.copy(studioRig.plinthRestPos);
      tmpPlinthPos.y += Math.sin(elapsed * 2.4) * 0.028;

      studioRig.productCarrier.position.lerpVectors(tmpPlinthPos, tmpHandWorld, smoothPickup);
      studioRig.productCarrier.position.y += Math.sin(smoothPickup * Math.PI) * 0.1;

      if (prodRig) {
        studioRig.productStandMount.rotation.y = elapsed * (0.85 + smoothPickup * 0.55);
        studioRig.productStandMount.scale.setScalar(0.36 + smoothPickup * 0.045);
      }

      // 5. Luminous Studio Rim Halo sweeping across the marble broadcast desk & studio arch
      tmpHaloColor.set(spec.haloHex);
      curHaloColor.lerp(tmpHaloColor, Math.min(1, dt * 4.5));

      st.haloSweepPhase += dt * spec.haloSweepSpeed * (1 + pulseLift * 0.75);
      const sweepX = Math.sin(st.haloSweepPhase * 1.9) * 1.68;
      studioRig.deskHaloSweep.position.x = sweepX;
      studioRig.deskHaloSweepMat.color.copy(curHaloColor);
      studioRig.deskHaloSweepMat.opacity = 0.62 + 0.34 * Math.abs(Math.cos(st.haloSweepPhase * 2.2));

      studioRig.deskTrimMat.color.copy(curHaloColor);
      studioRig.deskTrimMat.emissive.copy(curHaloColor);
      studioRig.deskTrimMat.emissiveIntensity = 0.32 + spec.haloIntensity * 0.42;

      studioRig.standNeonMat.color.copy(curHaloColor);
      studioRig.standNeonMat.emissive.copy(curHaloColor);
      studioRig.standNeonMat.emissiveIntensity = 0.6 + Math.sin(elapsed * 4.2) * 0.22 + smoothPickup * 0.25;

      studioRig.studioArcMat.color.copy(curHaloColor);
      studioRig.studioArcMat.emissive.copy(curHaloColor);
      studioRig.studioArcMat.emissiveIntensity = 0.48 + spec.haloIntensity * 0.38;

      studioRig.handHaloMat.color.copy(curHaloColor);
      studioRig.handHaloMat.opacity = smoothPickup * 0.68;
      studioRig.handHaloRing.scale.setScalar(0.85 + Math.sin(elapsed * 5.0) * 0.08 + smoothPickup * 0.22);

      // 6. Smooth camera transition between Host / Pickup Closeup / Studio Wide angles
      const poses = st.variant === 'hero' ? CAM_POSES_HERO : CAM_POSES_VERTICAL;
      const pose = poses[st.camAngle];
      const minAspect = st.variant === 'hero' ? 1.35 : 0.78;
      const aspectBoost = camera.aspect < minAspect ? minAspect / Math.max(0.55, camera.aspect) : 1.0;
      goalPos.set(
        pose.pos[0] + st.orbitYawOffset * 1.7,
        pose.pos[1],
        pose.pos[2] * aspectBoost,
      );
      goalTarget.set(...pose.target);

      const lerpAlpha = Math.min(1, dt * 4.8);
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
  }, [variant]);

  useEffect(() => {
    if (stateRef.current.model3d !== product.model3d) {
      stateRef.current.model3d = product.model3d;
      rebuildProductRef.current?.();
      stateRef.current.pickupPulseSec = 3.8;
    }
    tintProductRef.current?.();
  }, [product.model3d, colorway.primaryHex, colorway.accentHex, colorway.surfaceHex]);

  const discPct = getDiscountPercent(product.priceVnd, product.originalPriceVnd);
  const remQuota = Math.max(0, product.flashSaleQuota - product.flashSaleSold);
  const resolvedPitchLine =
    hostPitchLine ??
    buildDirectorPitchLine({
      beatId: activeBeat,
      productShortName: product.shortName[lang],
      discountPct: discPct,
      remainingQuota: remQuota,
      lang,
    });

  const isHero = variant === 'hero';

  return (
    <div
      className={`nm-stage-shell nm-stage-dark ${isHero ? 'nm-stage-live-hero' : 'nm-stage-live'}`}
      data-testid="live-host-stage-3d"
    >
      <div ref={hostRef} className="nm-stage-canvas" aria-label="Live Host Studio 3D" />

      {/* Top Live Stream Overlay + Danmaku & Opt-In Foley Audio Toggles (Single Clean Row) */}
      <div className="nm-stage-hud-top nm-live-hud-single-row">
        <div className="nm-stage-badges">
          <span className="nm-live-pill">
            <span className="nm-live-dot" />
            LIVE · {(viewerCount / 1000).toFixed(1)}K
          </span>
          <span className="nm-3d-pill">MC BẢO TRÂM · {fps} FPS</span>
        </div>

        <div className="nm-stage-controls">
          <button
            type="button"
            className={`nm-hud-toggle-btn ${danmakuEnabled ? 'active' : ''}`}
            data-testid="toggle-danmaku-btn"
            onClick={onToggleDanmaku}
            title={lang === 'vi' ? 'Bật/Tắt bình luận bay Danmaku' : 'Show/Hide Floating Danmaku'}
          >
            <IconDanmaku size={12} />
            <span>{danmakuEnabled ? 'Danmaku: ON' : 'Danmaku: OFF'}</span>
          </button>

          <button
            type="button"
            className={`nm-hud-toggle-btn ${soundEnabled ? 'active-sound' : ''}`}
            data-testid="toggle-sound-btn"
            onClick={onToggleSound}
            title={lang === 'vi' ? 'Âm thanh hiệu ứng Live Studio (mặc định tắt)' : 'Live Studio Web Audio Foley (muted by default)'}
          >
            {soundEnabled ? <IconSoundOn size={12} /> : <IconSoundOff size={12} />}
            <span>{soundEnabled ? 'Sound: ON' : 'Sound: OFF'}</span>
          </button>

          {isHero && (
            <div className="nm-light-group">
              {(
                [
                  { id: 'host-wide', vi: 'MC', en: 'Host' },
                  { id: 'product-closeup', vi: 'Cận', en: 'Zoom' },
                  { id: 'studio-angle', vi: 'Wide', en: 'Wide' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  className={`nm-chip-btn ${effectiveCamAngle === btn.id ? 'active' : ''}`}
                  onClick={() => setCamOverride(btn.id)}
                >
                  {btn[lang]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Floating Viewer Danmaku & Purchase Ticker Overlay */}
      <LiveDanmakuOverlay items={danmakuItems} enabled={danmakuEnabled} compact={!isHero} />

      {/* Bottom: 4-Phase Live Show Activity Director + MC Subtitle + Color Swatches */}
      <div className="nm-live-subtitle-wrap">
        <div className="nm-director-bar" role="group" aria-label="Live Show Activity Director">
          <div className="nm-director-beats">
            {LIVE_SHOW_BEATS.map((b) => (
              <button
                key={b.id}
                type="button"
                data-testid={`live-beat-${b.id}`}
                className={`nm-director-btn ${activeBeat === b.id ? 'active' : ''}`}
                style={activeBeat === b.id ? { borderColor: b.haloHex, background: b.haloHex } : undefined}
                onClick={() => onSelectBeat(b.id)}
              >
                {isHero ? b.label[lang] : b.shortLabel[lang]}
              </button>
            ))}
          </div>
          <button
            type="button"
            data-testid="live-autocycle-btn"
            className={`nm-director-auto ${autoCycle ? 'active' : ''}`}
            onClick={onToggleAutoCycle}
          >
            {autoCycle ? (lang === 'vi' ? 'Auto: ON' : 'Auto: ON') : (lang === 'vi' ? 'Auto: OFF' : 'Auto: OFF')}
          </button>
        </div>

        <div className="nm-live-bottom-row">
          <div className="nm-live-subtitle">
            <span className="nm-live-sub-tag" style={{ background: beatSpec.haloHex }}>
              {beatSpec.stepCode} · MC
            </span>
            <span>“{resolvedPitchLine}”</span>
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
    </div>
  );
}
