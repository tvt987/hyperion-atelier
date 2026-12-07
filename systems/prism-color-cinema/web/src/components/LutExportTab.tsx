import React, { startTransition, useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  exportCubeLut,
  GamutCoverageResult,
  GradeParameters,
  SPACE_SPECS,
} from "../engine/colorScience";
import { TranslationStrings } from "../i18n/translations";

interface LutExportTabProps {
  grade: GradeParameters;
  gamutCoverage: GamutCoverageResult;
  t: TranslationStrings;
}

const LutExportTab: React.FC<LutExportTabProps> = ({ grade, gamutCoverage, t }) => {
  const [lutTitle, setLutTitle] = useState("Prism_ACES20_Master_Grade");
  const [lutSize, setLutSize] = useState<17 | 33>(33);
  const [copiedCdl, setCopiedCdl] = useState(false);
  const [sha256Hex, setSha256Hex] = useState<string>("");
  const [apiStatus, setApiStatus] = useState<"idle" | "ok" | "offline">("idle");
  const [apiDigest, setApiDigest] = useState<string>("");

  const deferredTitle = useDeferredValue(lutTitle);
  const deferredSize = useDeferredValue(lutSize);
  const deferredGrade = useDeferredValue(grade);

  const lutExport = useMemo(
    () => exportCubeLut(deferredTitle, deferredSize, deferredGrade),
    [deferredTitle, deferredSize, deferredGrade],
  );

  // Compute real SHA-256 digest via WebCrypto when available
  useEffect(() => {
    let active = true;
    const computeSha = async () => {
      try {
        if (typeof crypto !== "undefined" && crypto.subtle) {
          const buf = new TextEncoder().encode(lutExport.cubeContent);
          const hashBuf = await crypto.subtle.digest("SHA-256", buf);
          const hex = Array.from(new Uint8Array(hashBuf))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
          if (active) setSha256Hex(hex);
          return;
        }
      } catch {
        // Fallback to deterministic FNV-1a hex fingerprint
      }
      if (active) setSha256Hex(lutExport.fingerprintHex);
    };
    void computeSha();
    return () => {
      active = false;
    };
  }, [lutExport]);

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyCdl = async () => {
    try {
      await navigator.clipboard.writeText(lutExport.ascCdlXml);
      setCopiedCdl(true);
      window.setTimeout(() => setCopiedCdl(false), 1800);
    } catch {
      setCopiedCdl(false);
    }
  };

  const handleVerifyBackend = async () => {
    try {
      const resp = await fetch("http://localhost:8000/api/v1/export-lut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: lutTitle,
          lut_size: lutSize,
          include_full_cube: false,
          grade: {
            exposure_ev: grade.exposureEv,
            temperature_k: grade.temperatureK,
            tint: grade.tint,
            lift: grade.lift,
            gamma: grade.gamma,
            gain: grade.gain,
            saturation: grade.saturation,
            contrast: grade.contrast,
            working_space: grade.workingSpace,
            target_display: grade.targetDisplay,
          },
        }),
      });
      if (!resp.ok) throw new Error("Non-200 response");
      const json = (await resp.json()) as { sha256: string };
      setApiDigest(json.sha256);
      setApiStatus("ok");
    } catch {
      setApiStatus("offline");
    }
  };

  return (
    <div className="export-layout">
      <div className="export-top-grid">
        {/* Left: LUT Export Controls & Metrics */}
        <section className="studio-card">
          <div className="card-head-compact">
            <h2 className="card-title">{t.exportTitle}</h2>
            <p className="card-sub">{t.exportSub}</p>
          </div>

          <div className="export-form-grid">
            <label className="field-block">
              <span className="field-label">{t.exportLutTitle}</span>
              <input
                type="text"
                className="studio-input"
                maxLength={64}
                value={lutTitle}
                onChange={(e) => setLutTitle(e.target.value)}
              />
            </label>

            <div className="field-block">
              <span className="field-label">{t.exportResolution}</span>
              <div className="res-toggle">
                <button
                  type="button"
                  className={`res-btn ${lutSize === 33 ? "active" : ""}`}
                  onClick={() => startTransition(() => setLutSize(33))}
                >
                  33x33x33 (35,937)
                </button>
                <button
                  type="button"
                  className={`res-btn ${lutSize === 17 ? "active" : ""}`}
                  onClick={() => startTransition(() => setLutSize(17))}
                >
                  17x17x17 (4,913)
                </button>
              </div>
            </div>
          </div>

          <div className="export-metrics-grid">
            <div className="export-stat">
              <span className="mini-lbl">{t.exportEntries}</span>
              <strong className="mono-val">{lutExport.entryCount.toLocaleString()}</strong>
            </div>
            <div className="export-stat">
              <span className="mini-lbl">{t.exportMeanShift}</span>
              <strong className="mono-val">{lutExport.meanRgbShift.toFixed(4)}</strong>
            </div>
            <div className="export-stat">
              <span className="mini-lbl">{t.exportClipped}</span>
              <strong className="mono-val">{lutExport.clippedEntryPct.toFixed(2)}%</strong>
            </div>
            <div className="export-stat wide">
              <span className="mini-lbl">{t.exportChecksum} (SHA-256)</span>
              <strong className="mono-val hash-val">
                {(sha256Hex || lutExport.fingerprintHex).slice(0, 32)}...
              </strong>
            </div>
          </div>

          <div className="export-actions">
            <button
              type="button"
              className="btn-primary-gold"
              onClick={() =>
                downloadBlob(lutExport.cubeContent, `${lutExport.title}_${lutSize}.cube`, "text/plain")
              }
            >
              {t.exportDownloadCube}
            </button>
            <button
              type="button"
              className="btn-secondary-cyan"
              onClick={() =>
                downloadBlob(lutExport.ascCdlXml, `${lutExport.title}.cdl`, "application/xml")
              }
            >
              {t.exportDownloadCdl}
            </button>
            <button type="button" className="btn-ghost" onClick={handleCopyCdl}>
              {copiedCdl ? t.exportCopied : t.exportCopyCdl}
            </button>
            <button type="button" className="btn-ghost" onClick={() => window.print()}>
              {t.exportDownloadQcPdf}
            </button>
          </div>

          <div className="backend-sync-strip">
            <button type="button" className="btn-ghost" onClick={handleVerifyBackend}>
              {t.exportApiSyncBtn}
            </button>
            <span className={`sync-note ${apiStatus}`}>
              {apiStatus === "idle" && t.exportApiSyncIdle}
              {apiStatus === "ok" && `${t.exportApiSyncOk} (${apiDigest.slice(0, 12)})`}
              {apiStatus === "offline" && t.exportApiSyncOffline}
            </span>
          </div>
        </section>

        {/* Right: Code Preview for .cube & ASC-CDL XML */}
        <section className="studio-card code-card">
          <div className="code-block-group">
            <div className="section-label">{t.exportCubePreviewTitle}</div>
            <pre className="studio-code">{lutExport.cubePreview}</pre>
          </div>
          <div className="code-block-group">
            <div className="section-label">{t.exportCdlXmlTitle}</div>
            <pre className="studio-code xml-code">{lutExport.ascCdlXml}</pre>
          </div>
        </section>
      </div>

      {/* Gamut Coverage & 3D OKLab Volume Reference Matrix */}
      <section className="studio-card">
        <div className="card-head-compact">
          <h2 className="card-title">{t.exportGamutTableTitle}</h2>
        </div>
        <div className="table-scroll">
          <table className="studio-table">
            <thead>
              <tr>
                <th>Color Space</th>
                <th>White</th>
                <th>Primaries (R / G / B xy)</th>
                <th>CIE xy Area</th>
                <th>CIE 1931 %</th>
                <th>Pointer %</th>
                <th>OKLab Vol (mL³)</th>
              </tr>
            </thead>
            <tbody>
              {gamutCoverage.spaces.map((sp) => (
                <tr key={sp.space}>
                  <td>
                    <span className="gamut-name">
                      <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS[sp.space].hexColor }} />
                      {sp.space}
                    </span>
                  </td>
                  <td className="mono-val">{sp.whitePointName}</td>
                  <td className="mono-val">
                    ({sp.primariesXy.R[0].toFixed(3)},{sp.primariesXy.R[1].toFixed(3)}) / (
                    {sp.primariesXy.G[0].toFixed(3)},{sp.primariesXy.G[1].toFixed(3)}) / (
                    {sp.primariesXy.B[0].toFixed(3)},{sp.primariesXy.B[1].toFixed(3)})
                  </td>
                  <td className="mono-val">{sp.cieXyArea.toFixed(5)}</td>
                  <td className="mono-val">{sp.cie1931CoveragePct.toFixed(2)}%</td>
                  <td className="mono-val">{sp.pointersGamutCoveragePct.toFixed(1)}%</td>
                  <td className="mono-val accent-gold">{sp.oklabVolumeMilli.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default LutExportTab;
