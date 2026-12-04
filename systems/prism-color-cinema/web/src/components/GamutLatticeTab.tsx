import React, { useRef, useState } from "react";
import { GamutCoverageResult, GradePipelineResult, SPACE_SPECS } from "../engine/colorScience";
import { TranslationStrings } from "../i18n/translations";
import {
  CameraPresetId,
  GamutLayerVisibility,
  ThreeGamutViewport,
} from "./ThreeGamutViewport";

interface GamutLatticeTabProps {
  pipeline: GradePipelineResult;
  gamutCoverage: GamutCoverageResult;
  cameraPreset: CameraPresetId;
  onCameraPresetChange: (preset: CameraPresetId) => void;
  cameraResetSignal: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  t: TranslationStrings;
}

const GamutLatticeTab: React.FC<GamutLatticeTabProps> = ({
  pipeline,
  gamutCoverage,
  cameraPreset,
  onCameraPresetChange,
  cameraResetSignal,
  isPlaying,
  onTogglePlay,
  t,
}) => {
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [layers, setLayers] = useState<GamutLayerVisibility>({
    sRGB: true,
    DisplayP3: true,
    Rec2020: true,
    ACEScg: true,
    lattice: true,
    patches: true,
  });

  const toggleLayer = (key: keyof GamutLayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const oogLatticeCount = pipeline.lattice.filter((v) => v.outOfGamut).length;

  return (
    <div className="viewport-column">
      <div className="studio-card viewport-card">
        <div className="card-head-row">
          <div>
            <h2 className="card-title">{t.viewportTitle}</h2>
            <p className="card-sub">{t.viewportSubtitle}</p>
          </div>
          <div className="stage-header-controls">
            <span
              className="fps-telemetry-pill"
              data-testid="fps-telemetry-pill"
              aria-label={t.fpsLabel}
            >
              <span className="fps-dot" />
              <span ref={fpsPillRef}>60 FPS | 16.7 ms</span>
            </span>
            <div className="cam-preset-group" role="group" aria-label="Camera presets">
              {(
                [
                  { id: "GAMUT" as const, label: t.camGamut },
                  { id: "LUT_LATTICE" as const, label: t.camLattice },
                  { id: "CHROMATICITY" as const, label: t.camChromaticity },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  className={`cam-btn ${cameraPreset === cam.id ? "active" : ""}`}
                  onClick={() => onCameraPresetChange(cam.id)}
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                className={`cam-btn ${!isPlaying ? "active" : ""}`}
                onClick={onTogglePlay}
              >
                {isPlaying ? t.pauseTurntable : t.playTurntable}
              </button>
            </div>
          </div>
        </div>

        {/* Layer toggle strip */}
        <div className="layer-toggle-bar">
          {(
            [
              { key: "ACEScg" as const, label: t.layerAcescg, color: SPACE_SPECS.ACEScg.hexColor },
              { key: "Rec2020" as const, label: t.layerRec2020, color: SPACE_SPECS.Rec2020.hexColor },
              { key: "DisplayP3" as const, label: t.layerP3, color: SPACE_SPECS.DisplayP3.hexColor },
              { key: "sRGB" as const, label: t.layerSrgb, color: SPACE_SPECS.sRGB.hexColor },
              { key: "lattice" as const, label: t.layerLattice, color: "#9CA3AF" },
              { key: "patches" as const, label: t.layerPatches, color: "#F59E0B" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              className={`layer-chip ${layers[item.key] ? "on" : "off"}`}
              onClick={() => toggleLayer(item.key)}
            >
              <i className="swatch-dot" style={{ backgroundColor: item.color }} />
              {item.label}
            </button>
          ))}
          <span className="lattice-stat-badge">
            729 LUT Nodes | {oogLatticeCount} OOG
          </span>
        </div>

        <ThreeGamutViewport
          pipeline={pipeline}
          cameraPreset={cameraPreset}
          cameraResetSignal={cameraResetSignal}
          isPlaying={isPlaying}
          fpsPillRef={fpsPillRef}
          layers={layers}
          t={t}
        />
      </div>

      {/* Volumetric Gamut Telemetry Strip */}
      <div className="gamut-compare-strip">
        {gamutCoverage.spaces.map((sp) => (
          <div key={sp.space} className="gamut-stat-card">
            <div className="gamut-stat-head">
              <span className="gamut-name">
                <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS[sp.space].hexColor }} />
                {sp.space}
              </span>
              <span className="whitepoint-tag">{sp.whitePointName}</span>
            </div>
            <div className="gamut-stat-metrics">
              <div>
                <span className="mini-lbl">CIE 1931</span>
                <strong className="mono-val">{sp.cie1931CoveragePct.toFixed(1)}%</strong>
              </div>
              <div>
                <span className="mini-lbl">OKLab Vol</span>
                <strong className="mono-val">{sp.oklabVolumeMilli.toFixed(1)} mL³</strong>
              </div>
              <div>
                <span className="mini-lbl">Pointer</span>
                <strong className="mono-val">{sp.pointersGamutCoveragePct.toFixed(1)}%</strong>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default GamutLatticeTab;
