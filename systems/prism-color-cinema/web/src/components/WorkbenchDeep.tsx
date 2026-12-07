import React, { useDeferredValue, useMemo, useState } from "react";
import {
  acescctDecodeRgb,
  acescctEncodeRgb,
  AP1_TO_AP0,
  evaluateAnalyticalDisplayRgb,
  exportCubeLut,
  GamutCoverageResult,
  GradeParameters,
  GradePipelineResult,
  mat3MulVec,
  parseCubeLut,
  trilinearLutEval,
  Vec3,
} from "../engine/colorScience";
import { TranslationStrings } from "../i18n/translations";
import ColorCheckerTab from "./ColorCheckerTab";
import LutExportTab from "./LutExportTab";
import ScopesToneMapTab from "./ScopesToneMapTab";

interface WorkbenchDeepProps {
  grade: GradeParameters;
  pipeline: GradePipelineResult;
  gamutCoverage: GamutCoverageResult;
  selectedPatchIdx: number;
  onSelectPatch: (idx: number) => void;
  t: TranslationStrings;
}

const AcescctTrilinearProbe: React.FC<{
  grade: GradeParameters;
  t: TranslationStrings;
}> = ({ grade, t }) => {
  const [probeRgb, setProbeRgb] = useState<[number, number, number]>([0.73, 0.41, 0.22]);
  const deferredProbeRgb = useDeferredValue(probeRgb);
  const deferredGrade = useDeferredValue(grade);

  const probeStats = useMemo(() => {
    const linSample: Vec3 = [deferredProbeRgb[0], deferredProbeRgb[1], deferredProbeRgb[2]];
    const cct = acescctEncodeRgb(linSample);
    const decoded = acescctDecodeRgb(cct);
    const rtErr = Math.max(
      Math.abs(decoded[0] - linSample[0]),
      Math.abs(decoded[1] - linSample[1]),
      Math.abs(decoded[2] - linSample[2]),
    );
    const ap0 = mat3MulVec(AP1_TO_AP0, linSample);

    const exported17 = exportCubeLut("Probe_17", 17, deferredGrade);
    const parsed = parseCubeLut(exported17.cubeContent);
    const tri = trilinearLutEval(parsed.table, parsed.lutSize, linSample);
    const ana = evaluateAnalyticalDisplayRgb(linSample, deferredGrade);
    const lutErr = Math.max(
      Math.abs(tri[0] - ana[0]),
      Math.abs(tri[1] - ana[1]),
      Math.abs(tri[2] - ana[2]),
    );

    return { cct, rtErr, ap0, tri, ana, lutErr };
  }, [deferredProbeRgb, deferredGrade]);

  return (
    <section className="studio-card" id="wb-probe">
      <div className="card-head-compact">
        <h2 className="card-title">{t.probeTitle}</h2>
        <p className="card-sub">{t.probeSub}</p>
      </div>

      <div className="probe-grid">
        <div className="probe-pane">
          <div className="section-label">{t.probeAcescctTitle}</div>
          <div className="probe-sliders">
            {(
              [
                { label: "R", idx: 0 as const, cls: "ch-r" },
                { label: "G", idx: 1 as const, cls: "ch-g" },
                { label: "B", idx: 2 as const, cls: "ch-b" },
              ] as const
            ).map((ch) => (
              <label key={ch.label} className="lgg-row">
                <span className={`ch-tag ${ch.cls}`}>{ch.label}</span>
                <input
                  type="range"
                  min={0.01}
                  max={1.0}
                  step={0.01}
                  value={probeRgb[ch.idx]}
                  onChange={(e) => {
                    const next: [number, number, number] = [...probeRgb];
                    next[ch.idx] = parseFloat(e.target.value);
                    setProbeRgb(next);
                  }}
                />
                <span className="lgg-val">{probeRgb[ch.idx].toFixed(2)}</span>
              </label>
            ))}
          </div>
          <div className="probe-rows">
            <div className="insp-row">
              <span>{t.probeLinearInput}</span>
              <strong className="mono-val">{probeRgb.map((v) => v.toFixed(4)).join("  ")}</strong>
            </div>
            <div className="insp-row">
              <span>{t.probeAcescctOut}</span>
              <strong className="mono-val accent-gold">{probeStats.cct.map((v) => v.toFixed(5)).join("  ")}</strong>
            </div>
            <div className="insp-row">
              <span>{t.probeRoundtripErr}</span>
              <strong className="mono-val accent-cyan">{probeStats.rtErr.toExponential(2)}</strong>
            </div>
            <div className="insp-row">
              <span>{t.probeAp0Out}</span>
              <strong className="mono-val">{probeStats.ap0.map((v) => v.toFixed(5)).join("  ")}</strong>
            </div>
          </div>
        </div>

        <div className="probe-pane">
          <div className="section-label">{t.probeLutTitle}</div>
          <div className="probe-rows">
            <div className="insp-row">
              <span>{t.probeTrilinearOut}</span>
              <strong className="mono-val accent-gold">{probeStats.tri.map((v) => v.toFixed(5)).join("  ")}</strong>
            </div>
            <div className="insp-row">
              <span>{t.probeAnalyticalOut}</span>
              <strong className="mono-val">{probeStats.ana.map((v) => v.toFixed(5)).join("  ")}</strong>
            </div>
            <div className="insp-row">
              <span>{t.probeInterpErr}</span>
              <strong className="mono-val accent-cyan">{probeStats.lutErr.toFixed(6)}</strong>
            </div>
          </div>
          <div className="probe-matrix-note">
            <span>AMPAS S-2016-001 CUT1=0.0078125 · Iridas Red-Fastest Trilinear (8-Corner Cube)</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export const WorkbenchDeep: React.FC<WorkbenchDeepProps> = ({
  grade,
  pipeline,
  gamutCoverage,
  selectedPatchIdx,
  onSelectPatch,
  t,
}) => {
  return (
    <section className="workbench-deep" aria-label={t.workbenchHeading}>
      <div className="workbench-banner">
        <div>
          <h2 className="workbench-heading">{t.workbenchHeading}</h2>
          <p className="workbench-sub">{t.workbenchSub}</p>
        </div>
        <nav className="workbench-jump-nav" aria-label="Workbench sections">
          <button
            type="button"
            className="jump-pill"
            onClick={() => document.getElementById("wb-scopes")?.scrollIntoView({ behavior: "smooth" })}
          >
            {t.sectionScopes}
          </button>
          <button
            type="button"
            className="jump-pill"
            onClick={() => document.getElementById("wb-checker")?.scrollIntoView({ behavior: "smooth" })}
          >
            {t.sectionChecker}
          </button>
          <button
            type="button"
            className="jump-pill"
            onClick={() => document.getElementById("wb-probe")?.scrollIntoView({ behavior: "smooth" })}
          >
            {t.sectionProbe}
          </button>
          <button
            type="button"
            className="jump-pill"
            onClick={() => document.getElementById("wb-export")?.scrollIntoView({ behavior: "smooth" })}
          >
            {t.sectionExport}
          </button>
        </nav>
      </div>

      <div id="wb-scopes" className="workbench-section">
        <ScopesToneMapTab pipeline={pipeline} gamutCoverage={gamutCoverage} t={t} />
      </div>

      <div id="wb-checker" className="workbench-section">
        <ColorCheckerTab
          pipeline={pipeline}
          selectedIdx={selectedPatchIdx}
          onSelectIdx={onSelectPatch}
          t={t}
        />
      </div>

      <div className="workbench-section">
        <AcescctTrilinearProbe grade={grade} t={t} />
      </div>

      <div id="wb-export" className="workbench-section">
        <LutExportTab grade={grade} gamutCoverage={gamutCoverage} t={t} />
      </div>
    </section>
  );
};

export default WorkbenchDeep;
