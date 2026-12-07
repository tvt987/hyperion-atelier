import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  AbyssalOceanSceneController,
  type AbyssalSceneSyncState,
  type CameraPreset,
  type DeployedBeaconState,
  type LightingVisualMode,
  type StageClickMode,
  type StageOverlaysState,
} from "../engine/abyssalSceneEngine";
import type { AbyssalActivityPhase } from "../engine/abyssalActivityDirector";
import type { GuidedTourStopId } from "../engine/abyssalGuidedTour";
import { seabedDepthM } from "../engine/sonarAcoustics";
import type { ProjectedCalloutPin, TvtStageMetrics } from "../graphics";
import type { TranslationBundle } from "../i18n/translations";

export type {
  CameraPreset,
  DeployedBeaconState,
  LightingVisualMode,
  StageClickMode,
  StageOverlaysState,
};

interface BathymetryCanvas3DProps {
  syncState: AbyssalSceneSyncState;
  fpsPillRef?: RefObject<HTMLSpanElement | null>;
  onDeployBeacon: (next: DeployedBeaconState) => void;
  onRelocateSourceDepth: (depthM: number) => void;
  onSelectAsset: (assetId: string | null) => void;
  onMissionProgressTick: (progress: number) => void;
  onActivityPhaseChange: (phase: AbyssalActivityPhase) => void;
  onTourStopChange?: (stopId: GuidedTourStopId, stopIndex: number) => void;
  onTourActiveChange?: (active: boolean) => void;
  onMetricsUpdate?: (metrics: TvtStageMetrics) => void;
  t: TranslationBundle;
}

export default function BathymetryCanvas3D({
  syncState,
  fpsPillRef,
  onDeployBeacon,
  onRelocateSourceDepth,
  onSelectAsset,
  onMissionProgressTick,
  onActivityPhaseChange,
  onTourStopChange,
  onTourActiveChange,
  onMetricsUpdate,
  t,
}: BathymetryCanvas3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<AbyssalOceanSceneController | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [callouts, setCallouts] = useState<ProjectedCalloutPin[]>([]);

  const callbacksRef = useRef({
    onDeployBeacon,
    onRelocateSourceDepth,
    onSelectAsset,
    onMissionProgressTick,
    onActivityPhaseChange,
    onTourStopChange,
    onTourActiveChange,
    onMetricsUpdate,
  });
  callbacksRef.current = {
    onDeployBeacon,
    onRelocateSourceDepth,
    onSelectAsset,
    onMissionProgressTick,
    onActivityPhaseChange,
    onTourStopChange,
    onTourActiveChange,
    onMetricsUpdate,
  };

  const initialStateRef = useRef(syncState);

  const fallbackProfile = useMemo(() => {
    const pts: Array<{ x: number; depth: number }> = [];
    for (let i = 0; i <= 48; i++) {
      const xm = -580 + (1160 * i) / 48;
      pts.push({ x: xm, depth: seabedDepthM(xm, 0, syncState.sitePreset) });
    }
    return pts;
  }, [syncState.sitePreset]);

  // Persistent mount: initializes ONCE and never unmounts across drawer/overlay switches
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let ctrl: AbyssalOceanSceneController;
    try {
      ctrl = new AbyssalOceanSceneController(container, initialStateRef.current, {
        onDeployBeacon: (next) => callbacksRef.current.onDeployBeacon(next),
        onRelocateSourceDepth: (d) => callbacksRef.current.onRelocateSourceDepth(d),
        onSelectAsset: (id) => callbacksRef.current.onSelectAsset(id),
        onMissionProgressTick: (p) => callbacksRef.current.onMissionProgressTick(p),
        onActivityPhaseChange: (phase) => callbacksRef.current.onActivityPhaseChange(phase),
        onTourStopChange: (stopId, idx) => callbacksRef.current.onTourStopChange?.(stopId, idx),
        onTourActiveChange: (active) => callbacksRef.current.onTourActiveChange?.(active),
        onCalloutsUpdate: (pins) => setCallouts(pins),
        onFpsUpdate: (label, metrics) => {
          if (fpsPillRef?.current) {
            fpsPillRef.current.textContent = label;
          }
          callbacksRef.current.onMetricsUpdate?.(metrics);
        },
      });
      controllerRef.current = ctrl;
    } catch {
      setWebglFailed(true);
      return;
    }

    return () => {
      controllerRef.current = null;
      ctrl.dispose();
      container.replaceChildren();
    };
  }, [fpsPillRef]);

  // Push reactive state deltas cleanly into the live 3D engine (zero remount!)
  useEffect(() => {
    controllerRef.current?.syncStateToScene(syncState);
  }, [syncState]);

  if (webglFailed) {
    const minD = Math.min(...fallbackProfile.map((p) => p.depth));
    const maxD = Math.max(...fallbackProfile.map((p) => p.depth));
    const pointsAttr = fallbackProfile
      .map((p, idx) => {
        const x = 40 + (idx / (fallbackProfile.length - 1)) * 720;
        const y = 70 + ((p.depth - minD) / Math.max(1, maxD - minD)) * 210;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

    return (
      <div className="canvas-fallback">
        <div className="fallback-header">
          <strong>{t.stage.fallbackTitle}</strong>
          <span>{t.stage.fallbackNote}</span>
        </div>
        <svg
          viewBox="0 0 800 320"
          className="fallback-svg"
          role="img"
          aria-label={t.stage.fallbackTitle}
        >
          <rect x="0" y="0" width="800" height="320" fill="#04101D" />
          <polygon
            points="400,48 160,260 640,260"
            fill="rgba(6, 182, 212, 0.16)"
            stroke="#06B6D4"
            strokeDasharray="5 4"
          />
          <polyline points={pointsAttr} fill="none" stroke="#14B8A6" strokeWidth="3" />
          <circle cx="400" cy="48" r="7" fill="#F59E0B" />
          <text x="415" y="52" fill="#E6F4F9" fontSize="12" fontFamily="monospace">
            AUV ALT {syncState.auvAltitudeM}m | SWATH {syncState.swathAngleDeg} deg
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="abyssal-stage-wrapper">
      <div
        ref={mountRef}
        className="bathymetry-canvas-mount"
        aria-label={t.stage.ariaLabel}
      />

      {callouts.length > 0 && (
        <div className="stage-callout-layer" aria-hidden="true">
          <svg className="callout-leader-svg" width="100%" height="100%">
            {callouts.map((pin) => (
              <g key={`leader-${pin.id}`}>
                <line
                  x1={pin.anchorX}
                  y1={pin.anchorY}
                  x2={pin.cardX}
                  y2={pin.cardY + pin.heightPx * 0.5}
                  stroke={pin.role === "selected" ? "#22D3EE" : "#94A3B8"}
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
                <circle
                  cx={pin.anchorX}
                  cy={pin.anchorY}
                  r="3.5"
                  fill={pin.role === "selected" ? "#22D3EE" : "#F59E0B"}
                />
              </g>
            ))}
          </svg>
          {callouts.map((pin) => (
            <div
              key={pin.id}
              className={`spatial-callout-card role-${pin.role}`}
              style={{
                left: `${pin.cardX}px`,
                top: `${pin.cardY}px`,
                minWidth: `${pin.widthPx}px`,
              }}
            >
              <div className="callout-head">
                <span className="callout-title">{pin.title}</span>
                {pin.badge && <span className="callout-badge mono">{pin.badge}</span>}
              </div>
              {pin.subtitle && <div className="callout-sub mono">{pin.subtitle}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
