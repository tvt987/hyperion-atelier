import React, { useMemo, useState } from "react";
import {
  exportBidsMetadata,
  formatChannelsTsv,
  formatEventsTsv,
  type AnalyzeEegResult,
  type MentalState,
  type NotchFreq,
  type ParadigmName,
} from "../engine/neuroDsp";
import type { Translations } from "../i18n/translations";
import { ImpedanceCapSvg } from "./EegCharts";

interface CalibrationExportTabProps {
  eeg: AnalyzeEegResult;
  selectedChannel: string;
  onSelectChannel: (name: string) => void;
  notchHz: NotchFreq;
  bandpassHighHz: number;
  mentalState: MentalState;
  seed: number;
  t: Translations;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const CalibrationExportTab: React.FC<CalibrationExportTabProps> = ({
  eeg,
  selectedChannel,
  onSelectChannel,
  notchHz,
  bandpassHighHz,
  mentalState,
  seed,
  t,
}) => {
  const [subjectId, setSubjectId] = useState("sub-01");
  const [sessionId, setSessionId] = useState("ses-01");
  const [taskName, setTaskName] = useState<ParadigmName>("motor_imagery");

  const bids = useMemo(
    () =>
      exportBidsMetadata({
        subject_id: /^sub-[A-Za-z0-9]+$/.test(subjectId) ? subjectId : "sub-01",
        session_id: /^ses-[A-Za-z0-9]+$/.test(sessionId) ? sessionId : "ses-01",
        task_name: taskName,
        sampling_rate_hz: eeg.sampling_rate_hz,
        bandpass_low_hz: eeg.bandpass_hz[0],
        bandpass_high_hz: bandpassHighHz,
        notch_hz: notchHz,
        mental_state: mentalState,
        seed,
      }),
    [subjectId, sessionId, taskName, eeg.sampling_rate_hz, eeg.bandpass_hz, bandpassHighHz, notchHz, mentalState, seed],
  );

  const goodCount = eeg.channels.filter((c) => c.status === "good").length;
  const warnCount = eeg.channels.length - goodCount;

  return (
    <div className="grid-two-col">
      {/* Left: Impedance Map & EDF+ Technical Summary */}
      <div className="lab-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">{t.calibration.impedanceTitle}</h2>
            <p className="card-subtitle">{t.calibration.impedanceSubtitle}</p>
          </div>
          <span className="badge badge--teal">{eeg.mean_impedance_kohm.toFixed(2)} kOhm</span>
        </div>

        <ImpedanceCapSvg
          channels={eeg.channels}
          selectedChannel={selectedChannel}
          onSelectChannel={onSelectChannel}
          t={t}
        />

        <div className="mini-stat-grid mini-stat-grid--3">
          <div className="mini-stat">
            <div className="mini-stat-label">{t.calibration.goodChannels}</div>
            <div className="mini-stat-val" style={{ color: "var(--accent-teal)" }}>
              {goodCount} / 64
            </div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.calibration.warningChannels}</div>
            <div className="mini-stat-val" style={{ color: warnCount > 0 ? "var(--accent-coral)" : "var(--ink-primary)" }}>
              {warnCount}
            </div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.calibration.referenceScheme}</div>
            <div className="mini-stat-val" style={{ fontSize: "13px" }}>
              CAR-64
            </div>
          </div>
        </div>

        <div>
          <div className="field-label">
            <span>{t.calibration.edfHeaderTitle}</span>
            <span className="mono-val">EDF+ v{bids.edf_plus_header.format_version}</span>
          </div>
          <div className="table-scroll">
            <table className="clinical-table">
              <tbody>
                <tr>
                  <td>Patient ID</td>
                  <td className="mono">{bids.edf_plus_header.patient_id}</td>
                </tr>
                <tr>
                  <td>Recording ID</td>
                  <td className="mono">{bids.edf_plus_header.recording_id}</td>
                </tr>
                <tr>
                  <td>Signals / Rate</td>
                  <td className="mono">
                    {bids.edf_plus_header.num_signals} ch @ {bids.edf_plus_header.sampling_rate_hz} Hz ({bids.edf_plus_header.physical_dimension})
                  </td>
                </tr>
                <tr>
                  <td>Prefiltering</td>
                  <td className="mono">{bids.edf_plus_header.prefiltering}</td>
                </tr>
                <tr>
                  <td>ADC Dynamic Range</td>
                  <td className="mono">
                    [{bids.edf_plus_header.physical_min_uv}, +{bids.edf_plus_header.physical_max_uv}] uV (16-bit signed)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right: BIDS v1.9.0 Exporter & Checksum */}
      <div className="lab-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">{t.calibration.bidsTitle}</h2>
            <p className="card-subtitle">{t.calibration.bidsSubtitle}</p>
          </div>
          <span className="badge badge--violet">BIDS v{bids.bids_version}</span>
        </div>

        <div className="mini-stat-grid mini-stat-grid--3">
          <div>
            <label className="field-label" htmlFor="bids-sub">
              {t.calibration.subjectId}
            </label>
            <input
              id="bids-sub"
              type="text"
              className="text-input"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="bids-ses">
              {t.calibration.sessionId}
            </label>
            <input
              id="bids-ses"
              type="text"
              className="text-input"
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="bids-task">
              {t.calibration.taskName}
            </label>
            <select
              id="bids-task"
              className="select-input"
              value={taskName}
              onChange={(e) => setTaskName(e.target.value as ParadigmName)}
            >
              <option value="motor_imagery">motor_imagery</option>
              <option value="p300_speller">p300_speller</option>
              <option value="resting_state">resting_state</option>
            </select>
          </div>
        </div>

        <div className="btn-row">
          <button
            type="button"
            className="action-btn action-btn--primary"
            onClick={() =>
              triggerDownload(bids.eeg_json_filename, JSON.stringify(bids.eeg_sidecar, null, 2), "application/json")
            }
          >
            {t.calibration.downloadJson}
          </button>
          <button
            type="button"
            className="action-btn action-btn--teal"
            onClick={() =>
              triggerDownload(bids.channels_tsv_filename, formatChannelsTsv(bids.channels), "text/tab-separated-values")
            }
          >
            {t.calibration.downloadChannels}
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() =>
              triggerDownload(bids.events_tsv_filename, formatEventsTsv(bids.events), "text/tab-separated-values")
            }
          >
            {t.calibration.downloadEvents}
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() => window.print()}
          >
            {t.calibration.printReport}
          </button>
        </div>

        <div className="mini-stat">
          <div className="mini-stat-label">{t.calibration.checksumLabel}</div>
          <div className="mini-stat-val" style={{ fontSize: "11px", wordBreak: "break-all", color: "var(--accent-violet)" }}>
            {bids.sha256_checksum}
          </div>
        </div>

        <div>
          <div className="field-label">
            <span>{t.calibration.eventsTitle}</span>
            <span className="mono-val">{bids.events_tsv_filename}</span>
          </div>
          <div className="table-scroll">
            <table className="clinical-table">
              <thead>
                <tr>
                  <th>{t.calibration.colOnset}</th>
                  <th>{t.calibration.colDuration}</th>
                  <th>{t.calibration.colTrialType}</th>
                  <th>{t.calibration.colCode}</th>
                </tr>
              </thead>
              <tbody>
                {bids.events.map((ev) => (
                  <tr key={`${ev.onset_sec}-${ev.value}`}>
                    <td className="mono">{ev.onset_sec.toFixed(1)}</td>
                    <td className="mono">{ev.duration_sec.toFixed(1)}</td>
                    <td className="mono">{ev.trial_type}</td>
                    <td className="mono">{ev.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div className="field-label">
            <span>{t.calibration.sidecarPreview}</span>
            <span className="mono-val">{bids.eeg_json_filename}</span>
          </div>
          <pre className="code-pre">{JSON.stringify(bids.eeg_sidecar, null, 2)}</pre>
        </div>
      </div>
    </div>
  );
};

export default CalibrationExportTab;
