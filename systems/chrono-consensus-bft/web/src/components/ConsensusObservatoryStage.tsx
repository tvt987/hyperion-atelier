import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CameraPreset,
  HlcTimestamp,
  PartitionSplitPct,
  ProtocolMeshMode,
  RoundExecutionResult,
  StudioLightingMode
} from '../engine/types';
import { formatHlcCompact } from '../engine/hlc';
import type { Translations } from '../i18n/translations';
import {
  ConsensusObservatoryScene,
  type ProjectedCalloutState
} from '../graphics/ConsensusObservatoryScene';
import {
  CONSENSUS_ACTIVITY_PHASES,
  type ConsensusActivityPhaseId,
  type ConsensusActivitySnapshot
} from '../engines/consensusActivityDirector';

interface ConsensusObservatoryStageProps {
  t: Translations;
  round: RoundExecutionResult;
  selectedValidatorId: string;
  onSelectValidator: (id: string) => void;
  onSlashSelectedValidator: (id: string) => void;
  cameraPreset: CameraPreset;
  onCameraPresetChange: (preset: CameraPreset) => void;
  lightingMode: StudioLightingMode;
  onLightingModeChange: (mode: StudioLightingMode) => void;
  protocolMeshMode: ProtocolMeshMode;
  onProtocolMeshModeChange: (mode: ProtocolMeshMode) => void;
  partitionSplitPct: PartitionSplitPct;
  onPartitionSplitChange: (pct: PartitionSplitPct) => void;
  activePhaseIndex: number;
  onActivePhaseChange: (idx: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  cameraResetSignal: number;
  hlcHead: HlcTimestamp;
}

export function ConsensusObservatoryStage({
  t,
  round,
  selectedValidatorId,
  onSelectValidator,
  onSlashSelectedValidator,
  cameraPreset,
  onCameraPresetChange,
  lightingMode,
  onLightingModeChange,
  protocolMeshMode,
  onProtocolMeshModeChange,
  partitionSplitPct,
  onPartitionSplitChange,
  activePhaseIndex,
  onActivePhaseChange,
  isPlaying,
  onTogglePlay,
  cameraResetSignal,
  hlcHead
}: ConsensusObservatoryStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const calloutBoxRef = useRef<HTMLDivElement | null>(null);
  const calloutTitleRef = useRef<HTMLDivElement | null>(null);
  const calloutSubRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ConsensusObservatoryScene | null>(null);

  const [autoOrbit, setAutoOrbit] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<boolean>(false);
  const [activityPhaseId, setActivityPhaseId] = useState<ConsensusActivityPhaseId>('LEADER_PROPOSE');
  const [activityAutoCycle, setActivityAutoCycle] = useState<boolean>(true);

  const onSelectRef = useRef(onSelectValidator);
  useEffect(() => {
    onSelectRef.current = onSelectValidator;
  }, [onSelectValidator]);

  const onPhaseChangeRef = useRef(onActivePhaseChange);
  useEffect(() => {
    onPhaseChangeRef.current = onActivePhaseChange;
  }, [onActivePhaseChange]);

  // Mount persistent WebGL2 Observatory ONCE (never unmounts on state changes!)
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const handleDirectDomCallout = (c: ProjectedCalloutState) => {
      const box = calloutBoxRef.current;
      if (!box) return;
      if (!c.visible) {
        box.style.opacity = '0';
        box.style.pointerEvents = 'none';
        return;
      }
      box.style.opacity = '1';
      box.style.transform = `translate3d(${c.screenX}px, ${c.screenY}px, 0)`;
      if (calloutTitleRef.current) {
        calloutTitleRef.current.textContent = `${c.validatorId} · ${c.moniker} [${c.status}]`;
      }
      if (calloutSubRef.current) {
        calloutSubRef.current.textContent = c.subtitle;
      }
    };

    try {
      const observatory = new ConsensusObservatoryScene(
        container,
        {
          round,
          selectedValidatorId,
          cameraPreset,
          lightingMode,
          protocolMeshMode,
          partitionSplitPct,
          activePhaseIndex,
          autoOrbit,
          isPlaying
        },
        {
          onSelectValidator: (id) => onSelectRef.current(id),
          onCalloutUpdate: handleDirectDomCallout,
          onActivityChange: (snap: ConsensusActivitySnapshot) => {
            setActivityPhaseId(snap.phaseId);
            setActivityAutoCycle(snap.autoCycle);
            onPhaseChangeRef.current(snap.phaseSpec.hotStuffPhaseIndex);
          },
          fpsElement: fpsPillRef.current
        }
      );
      sceneRef.current = observatory;
      const initSnap = observatory.getActivitySnapshot();
      setActivityPhaseId(initSnap.phaseId);
      setActivityAutoCycle(initSnap.autoCycle);
      setWebglError(false);
    } catch {
      setWebglError(true);
      return;
    }

    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
    // Intentionally mount ONCE for persistent canvas lifetime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push discrete state updates into the persistent 3D scene without unmounting canvas
  useEffect(() => {
    sceneRef.current?.syncState({
      round,
      selectedValidatorId,
      cameraPreset,
      lightingMode,
      protocolMeshMode,
      partitionSplitPct,
      activePhaseIndex,
      autoOrbit,
      isPlaying
    });
  }, [
    round,
    selectedValidatorId,
    cameraPreset,
    lightingMode,
    protocolMeshMode,
    partitionSplitPct,
    activePhaseIndex,
    autoOrbit,
    isPlaying
  ]);

  useEffect(() => {
    if (cameraResetSignal > 0) {
      sceneRef.current?.triggerCameraReset();
    }
  }, [cameraResetSignal]);

  const selectedValidator = useMemo(
    () =>
      round.validators.find((v) => v.validatorId === selectedValidatorId) ??
      round.validators.find((v) => v.isLeader) ??
      round.validators[0],
    [round.validators, selectedValidatorId]
  );

  const isDaylight = lightingMode === 'SWISS_DAYLIGHT';
  const activePhaseName = round.phases[activePhaseIndex]?.phase ?? 'DECIDE';
  const effectiveCommitted = round.metrics.committed && partitionSplitPct >= 70;
  const lightingLabel =
    lightingMode === 'SWISS_DAYLIGHT'
      ? t.lightDaylight
      : lightingMode === 'MIDNIGHT_AUDIT'
        ? t.lightMidnight
        : t.lightObsidian;

  const phaseLabels: Record<ConsensusActivityPhaseId, string> = {
    LEADER_PROPOSE: t.phasePropose,
    QUORUM_VOTE: t.phaseVote,
    BYZANTINE_TRAP: t.phaseByzantine,
    FINALITY_LOCK: t.phaseFinality
  };

  const handleSelectChoreographyPhase = (phaseId: ConsensusActivityPhaseId, hotStuffIdx: number) => {
    setActivityPhaseId(phaseId);
    setActivityAutoCycle(false);
    onActivePhaseChange(hotStuffIdx);
    sceneRef.current?.setActivityPhase(phaseId, true);
  };

  const handleToggleAutoCycle = () => {
    const next = !activityAutoCycle;
    setActivityAutoCycle(next);
    sceneRef.current?.setActivityAutoCycle(next);
  };

  return (
    <section className={`stage-card ${isDaylight ? 'daylight-frame' : ''}`} aria-label={t.stageTitle}>
      {/* Compact Single-Row Stage Command Toolbar */}
      <div className="stage-toolbar">
        <div className="toolbar-cluster">
          <div className="camera-group" role="group" aria-label="Camera presets">
            <button
              type="button"
              className={`cam-btn ${cameraPreset === 'HERO' ? 'active' : ''}`}
              onClick={() => onCameraPresetChange('HERO')}
            >
              {t.camHero}
            </button>
            <button
              type="button"
              className={`cam-btn ${cameraPreset === 'LEADER_STAR' ? 'active' : ''}`}
              onClick={() => onCameraPresetChange('LEADER_STAR')}
            >
              {t.camLeader}
            </button>
            <button
              type="button"
              className={`cam-btn ${cameraPreset === 'ZIGGURAT_MACRO' ? 'active' : ''}`}
              onClick={() => onCameraPresetChange('ZIGGURAT_MACRO')}
            >
              {t.camMacro}
            </button>
            <button
              type="button"
              className={`cam-btn ${cameraPreset === 'TOP_DOWN' ? 'active' : ''}`}
              onClick={() => onCameraPresetChange('TOP_DOWN')}
            >
              {t.camTopDown}
            </button>
          </div>

          <div className="camera-group" role="group" aria-label="Studio lighting">
            <button
              type="button"
              className={`cam-btn ${lightingMode === 'OBSIDIAN_QUORUM' ? 'active' : ''}`}
              onClick={() => onLightingModeChange('OBSIDIAN_QUORUM')}
            >
              {t.lightObsidian}
            </button>
            <button
              type="button"
              className={`cam-btn ${lightingMode === 'SWISS_DAYLIGHT' ? 'active' : ''}`}
              onClick={() => onLightingModeChange('SWISS_DAYLIGHT')}
            >
              {t.lightDaylight}
            </button>
            <button
              type="button"
              className={`cam-btn ${lightingMode === 'MIDNIGHT_AUDIT' ? 'active' : ''}`}
              onClick={() => onLightingModeChange('MIDNIGHT_AUDIT')}
            >
              {t.lightMidnight}
            </button>
          </div>
        </div>

        <div className="toolbar-cluster">
          <button
            type="button"
            className={`cam-btn pill-toggle ${protocolMeshMode === 'PBFT_QUADRATIC' ? 'active-amber' : ''}`}
            onClick={() =>
              onProtocolMeshModeChange(
                protocolMeshMode === 'HOTSTUFF_LINEAR' ? 'PBFT_QUADRATIC' : 'HOTSTUFF_LINEAR'
              )
            }
          >
            {protocolMeshMode === 'HOTSTUFF_LINEAR' ? 'HotStuff O(n)' : 'PBFT O(n^2)'}
          </button>

          <button
            type="button"
            className={`cam-btn pill-toggle ${partitionSplitPct < 100 ? 'active-crimson' : ''}`}
            onClick={() => {
              const nextSplit: PartitionSplitPct = partitionSplitPct === 100 ? 60 : partitionSplitPct === 60 ? 50 : 100;
              onPartitionSplitChange(nextSplit);
              if (nextSplit < 100) {
                onCameraPresetChange('ZIGGURAT_MACRO');
              } else {
                onCameraPresetChange('HERO');
              }
            }}
          >
            {partitionSplitPct === 100 ? t.btnCutawaySplit : `${t.cutawayActive} ${partitionSplitPct}/${100 - partitionSplitPct}`}
          </button>

          <div className="zoom-stepper" role="group" aria-label="3D Zoom">
            <button
              type="button"
              className="cam-btn zoom-btn"
              onClick={() => sceneRef.current?.zoomByFactor(0.84)}
              aria-label={t.zoomIn}
              title={t.zoomHint}
            >
              +
            </button>
            <button
              type="button"
              className="cam-btn zoom-btn"
              onClick={() => sceneRef.current?.zoomByFactor(1.18)}
              aria-label={t.zoomOut}
              title={t.zoomHint}
            >
              -
            </button>
          </div>

          <button
            type="button"
            className={`cam-btn pill-toggle ${!isPlaying ? 'active-amber' : ''}`}
            onClick={onTogglePlay}
          >
            {isPlaying ? t.simRunning : t.simPaused}
          </button>

          <button
            type="button"
            className={`cam-btn pill-toggle ${autoOrbit ? 'active' : ''}`}
            onClick={() => setAutoOrbit((prev) => !prev)}
          >
            {autoOrbit ? t.autoOrbitOn : t.autoOrbitOff}
          </button>
        </div>
      </div>

      {/* Persistent Above-the-Fold 3D Hero Canvas (>= 64% x 580px at 1440x900) */}
      <div className="stage-canvas-wrap">
        <div ref={hostRef} className="stage-canvas-host" data-testid="bft-hero-canvas-host" />

        {webglError && (
          <div className="webgl-fallback-notice mono">
            WebGL2 context unavailable — Deterministic BFT Twin active in analytical workbench below.
          </div>
        )}

        <div className="stage-hud-toprow">
          {/* Top-Left Live Quorum & Studio Mode Status Pill (mutates visibly on every toggle) */}
          <div className="stage-hud-topleft mono" data-testid="stage-status-hud">
            <div className="hud-row">
              <span className={`hud-dot ${effectiveCommitted ? 'emerald' : 'crimson'}`} />
              <strong>
                {effectiveCommitted
                  ? `${activePhaseName} QC LOCKED`
                  : partitionSplitPct <= 60
                    ? `SPLIT-BRAIN HALT (${partitionSplitPct}/${100 - partitionSplitPct})`
                    : 'SAFENODE HALTED'}
              </strong>
            </div>
            <div className="hud-sub">
              {lightingLabel} · {protocolMeshMode === 'HOTSTUFF_LINEAR' ? `O(n) ${round.metrics.hotStuffMessages}m` : `O(n^2) ${round.metrics.pbftMessages}m`} · V{round.pacemaker.effectiveView}
            </div>
            <div className="hud-hlc">
              {phaseLabels[activityPhaseId]} · HLC {formatHlcCompact(hlcHead)}
            </div>
          </div>

          {/* Top-Right Single Authoritative Rule-14 FPS Telemetry Pill */}
          <div className="stage-hud-topright">
            <span
              ref={fpsPillRef}
              className="fps-telemetry-pill mono"
              data-testid="fps-telemetry-pill"
            >
              WARMUP | SW
            </span>
            <span className="zoom-hint-chip mono">{t.zoomHint}</span>
          </div>
        </div>

        {/* Bottom-Left Compact 4-Phase Interactive Choreography Bar + Auto-Cycle + Legend */}
        <div className="stage-hud-bottomleft">
          <div
            className="choreography-bar"
            role="group"
            aria-label={t.choreographyLabel}
            data-testid="consensus-choreography-bar"
          >
            {CONSENSUS_ACTIVITY_PHASES.map((phase) => {
              const isActive = activityPhaseId === phase.id;
              return (
                <button
                  key={phase.id}
                  type="button"
                  className={`choreo-btn mono ${isActive ? `active phase-${phase.code}` : ''}`}
                  aria-pressed={isActive}
                  onClick={() => handleSelectChoreographyPhase(phase.id, phase.hotStuffPhaseIndex)}
                >
                  <span className="choreo-dot" style={{ background: phase.accentHex }} />
                  <span>{phaseLabels[phase.id]}</span>
                </button>
              );
            })}
            <button
              type="button"
              className={`choreo-auto-btn mono ${activityAutoCycle ? 'active' : ''}`}
              aria-pressed={activityAutoCycle}
              onClick={handleToggleAutoCycle}
              data-testid="choreography-auto-toggle"
            >
              <span className={`choreo-auto-dot ${activityAutoCycle ? 'on' : ''}`} />
              <span>{activityAutoCycle ? t.autoCycleOn : t.autoCycleOff}</span>
            </button>
          </div>
          <div className="stage-legend-inline">
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#f5b841' }} />
              {t.legendLeader}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#10b981' }} />
              {t.legendHonest}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#6366f1' }} />
              {t.legendSilent}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#ef4444' }} />
              {t.legendSlashed}
            </span>
          </div>
        </div>

        {/* Bottom-Right Selected Obelisk Quick Dossier & Click-to-Mutate Action */}
        {selectedValidator && (
          <div className="stage-hud-bottomright">
            <div className="sel-head mono">
              <span>{selectedValidator.validatorId}</span>
              <span className={`badge-mini ${selectedValidator.isQuarantined ? 'crimson' : selectedValidator.isLeader ? 'gold' : 'emerald'}`}>
                {selectedValidator.status}
              </span>
            </div>
            <div className="sel-moniker">{selectedValidator.moniker}</div>
            <div className="sel-meta mono">
              {selectedValidator.currentStake.toLocaleString('en-US')} CHR ({selectedValidator.stakeSharePct}%)
            </div>
            <button
              type="button"
              className="sel-mutate-btn"
              onClick={() => onSlashSelectedValidator(selectedValidator.validatorId)}
            >
              {selectedValidator.isQuarantined ? t.btnRestoreNode : t.btnSlashNode}
            </button>
          </div>
        )}

        {/* Zero-setState Direct-DOM Hover Callout Pin */}
        <div ref={calloutBoxRef} className="hover-callout-pin" aria-hidden="true">
          <div ref={calloutTitleRef} className="hover-callout-title mono" />
          <div ref={calloutSubRef} className="hover-callout-sub mono" />
        </div>
      </div>
    </section>
  );
}
