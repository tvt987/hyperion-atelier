import React, { useMemo, useState } from "react";
import type { AnalyzeEegResult, BandPowers } from "../engine/neuroDsp";
import type { Translations } from "../i18n/translations";
import { EegWaveformStripSvg, PsdSpectrumSvg } from "./EegCharts";

interface SpectralChannelsTabProps {
  eeg: AnalyzeEegResult;
  selectedChannel: string;
  onSelectChannel: (name: string) => void;
  enableFilters: boolean;
  onToggleFilters: () => void;
  t: Translations;
}

const BAND_COLORS: Record<keyof BandPowers, string> = {
  delta: "#111827",
  theta: "#0d9488",
  alpha: "#6d28d9",
  beta: "#4f46e5",
  gamma: "#e11d48",
};

const LOBES = ["All", "Prefrontal", "Frontal", "Motor", "Parietal", "Occipital", "Temporal"] as const;

const SpectralChannelsTab: React.FC<SpectralChannelsTabProps> = ({
  eeg,
  selectedChannel,
  onSelectChannel,
  enableFilters,
  onToggleFilters,
  t,
}) => {
  const [lobeFilter, setLobeFilter] = useState<string>("All");

  const filteredChannels = useMemo(() => {
    if (lobeFilter === "All") return eeg.channels;
    return eeg.channels.filter((c) => c.lobe === lobeFilter);
  }, [eeg.channels, lobeFilter]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="lab-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">{t.spectral.waveformTitle}</h2>
            <p className="card-subtitle">{t.spectral.waveformSubtitle}</p>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className={`action-btn ${enableFilters ? "action-btn--primary" : ""}`}
              onClick={onToggleFilters}
            >
              {enableFilters ? t.controls.filtersOn : t.controls.filtersOff}
            </button>
          </div>
        </div>
        <EegWaveformStripSvg leads={eeg.waveform_leads} timeMs={eeg.waveform_time_ms} t={t} />
      </div>

      <div className="grid-cortical">
        <div className="lab-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">{t.spectral.psdTitle}</h2>
              <p className="card-subtitle">{t.spectral.psdSubtitle}</p>
            </div>
            <span className="badge badge--teal">
              -{eeg.notch_attenuation_db.toFixed(1)} dB @ {eeg.notch_hz} Hz
            </span>
          </div>
          <PsdSpectrumSvg
            psdCurve={eeg.psd_curve}
            notchHz={eeg.notch_hz}
            peakAlphaHz={eeg.peak_alpha_freq_hz}
            t={t}
          />
        </div>

        <div className="lab-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">{t.spectral.bandBreakdown}</h2>
              <p className="card-subtitle">{t.controls.bandSummary}</p>
            </div>
            <span className="badge badge--violet">{eeg.dominant_band.toUpperCase()}</span>
          </div>
          <div className="band-list">
            {(["delta", "theta", "alpha", "beta", "gamma"] as const).map((band) => {
              const pct = eeg.relative_bandpower_pct[band];
              const pwr = eeg.global_bandpower_uv2[band];
              return (
                <div className="band-row" key={band}>
                  <div className="band-row-top">
                    <span>{t.bands[band]}</span>
                    <strong>
                      {pwr.toFixed(2)} uV2 ({pct.toFixed(1)}%)
                    </strong>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${Math.min(100, Math.max(2, pct))}%`, background: BAND_COLORS[band] }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mini-stat-grid" style={{ marginTop: "14px" }}>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kpis.peakAlpha}</div>
              <div className="mini-stat-val">{eeg.peak_alpha_freq_hz.toFixed(1)} Hz</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kpis.impedanceMean}</div>
              <div className="mini-stat-val">{eeg.mean_impedance_kohm.toFixed(2)} kOhm</div>
            </div>
          </div>
        </div>
      </div>

      <div className="lab-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">{t.spectral.channelTableTitle}</h2>
            <p className="card-subtitle">{t.spectral.channelTableSubtitle}</p>
          </div>
          <div className="pill-bar">
            {LOBES.map((lobe) => (
              <button
                key={lobe}
                type="button"
                className={`filter-pill ${lobeFilter === lobe ? "active" : ""}`}
                onClick={() => setLobeFilter(lobe)}
              >
                {lobe === "All" ? t.spectral.filterAll : lobe}
              </button>
            ))}
          </div>
        </div>

        <div className="table-scroll" style={{ maxHeight: "340px", overflowY: "auto" }}>
          <table className="clinical-table">
            <thead>
              <tr>
                <th>{t.spectral.colChannel}</th>
                <th>{t.spectral.colLobe}</th>
                <th>{t.spectral.colHemi}</th>
                <th>{t.spectral.colRms}</th>
                <th>{t.spectral.colAlpha}</th>
                <th>{t.spectral.colBeta}</th>
                <th>{t.spectral.colErd}</th>
                <th>{t.spectral.colImpedance}</th>
                <th>{t.spectral.colStatus}</th>
              </tr>
            </thead>
            <tbody>
              {filteredChannels.map((ch) => (
                <tr
                  key={ch.name}
                  onClick={() => onSelectChannel(ch.name)}
                  style={{
                    cursor: "pointer",
                    background: ch.name === selectedChannel ? "var(--accent-violet-soft)" : undefined,
                  }}
                >
                  <td className="mono" style={{ fontWeight: 700 }}>
                    {ch.name}
                  </td>
                  <td>{ch.lobe}</td>
                  <td className="mono">{ch.hemisphere}</td>
                  <td className="mono">{ch.rms_uv.toFixed(2)}</td>
                  <td className="mono">{ch.alpha_power.toFixed(2)}</td>
                  <td className="mono">{ch.beta_power.toFixed(2)}</td>
                  <td
                    className="mono"
                    style={{
                      color: ch.erd_pct < -15 ? "var(--accent-coral)" : ch.erd_pct > 10 ? "var(--accent-teal)" : "var(--ink-secondary)",
                      fontWeight: Math.abs(ch.erd_pct) > 15 ? 700 : 400,
                    }}
                  >
                    {ch.erd_pct > 0 ? `+${ch.erd_pct.toFixed(1)}` : ch.erd_pct.toFixed(1)}%
                  </td>
                  <td className="mono">{ch.impedance_kohm.toFixed(2)}</td>
                  <td>
                    <span className={`badge ${ch.status === "good" ? "badge--teal" : "badge--coral"}`}>
                      {ch.status === "good" ? t.spectral.statusGood : t.spectral.statusWarning}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SpectralChannelsTab;
