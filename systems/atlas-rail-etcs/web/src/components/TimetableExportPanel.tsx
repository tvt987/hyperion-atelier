import { useMemo, useState } from 'react';
import { formatMinutesAsClock } from '../engine/etcsEngine';
import type { RailMlExportResponse, TimetableRecoveryResponse } from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';

interface TimetableExportPanelProps {
  timetable: TimetableRecoveryResponse;
  railMl: RailMlExportResponse;
  t: TranslationDictionary;
}

export default function TimetableExportPanel({ timetable, railMl, t }: TimetableExportPanelProps) {
  const [copied, setCopied] = useState(false);

  const jsonPayload = useMemo(() => JSON.stringify(railMl, null, 2), [railMl]);

  const width = 820;
  const height = 340;
  const padL = 74;
  const padR = 26;
  const padT = 22;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allTimes: number[] = [];
  timetable.trains.forEach((tr) => {
    tr.stations.forEach((st) => {
      allTimes.push(st.scheduledMin, st.level2Min, st.level3Min);
    });
  });

  const minTime = Math.floor(Math.min(...allTimes) / 5) * 5;
  const maxTime = Math.ceil(Math.max(...allTimes) / 5) * 5;
  const spanTime = Math.max(15, maxTime - minTime);

  const mapX = (minuteVal: number) => padL + ((minuteVal - minTime) / spanTime) * plotW;
  const mapY = (kmVal: number) => padT + (kmVal / timetable.corridorLengthKm) * plotH;

  const timeTicks: number[] = [];
  const stepMin = spanTime > 70 ? 15 : 10;
  for (let m = minTime; m <= maxTime; m += stepMin) {
    timeTicks.push(m);
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonPayload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([jsonPayload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `atlas-rail-${railMl.etcsLevel.toLowerCase()}-railml32.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const disruptedTrain = timetable.trains.find((tr) => tr.isPrimaryDisrupted);
  const disruptionStation = disruptedTrain?.stations.find((st) => st.stationCode === timetable.disruptionStationCode);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.timetable.heading}</h2>
            <p className="panel-subtitle">{t.timetable.subtitle}</p>
          </div>
          <span className="status-chip chip-emerald">-{timetable.delayReductionPercent.toFixed(1)}% DELAY</span>
        </div>

        <div className="panel-body">
          <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 8, color: '#111827' }}>
            {t.timetable.mareyTitle}
          </div>

          <div className="chart-box">
            <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label={t.timetable.mareyTitle}>
              <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />

              {/* Horizontal Station Lines */}
              {timetable.corridorStations.map((st) => {
                const y = mapY(st.kilometer);
                return (
                  <g key={st.code}>
                    <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#D8DCE2" strokeWidth="1" />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fontWeight="700"
                      fill="#111827"
                      fontFamily="monospace"
                    >
                      {st.code} {st.kilometer}k
                    </text>
                  </g>
                );
              })}

              {/* Vertical Dispatch Clock Grid */}
              {timeTicks.map((m) => {
                const x = mapX(m);
                const label = formatMinutesAsClock(m).slice(0, 5);
                return (
                  <g key={m}>
                    <line x1={x} y1={padT} x2={x} y2={height - padB} stroke="#EEF1F5" strokeWidth="1" />
                    <text
                      x={x}
                      y={height - padB + 17}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="#4B5563"
                      fontFamily="monospace"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Marey Stringlines for All 8 Trains */}
              {timetable.trains.map((tr) => {
                const schedPts = tr.stations.map((s) => `${mapX(s.scheduledMin).toFixed(1)},${mapY(s.kilometer).toFixed(1)}`).join(' ');
                const l2Pts = tr.stations.map((s) => `${mapX(s.level2Min).toFixed(1)},${mapY(s.kilometer).toFixed(1)}`).join(' ');
                const l3Pts = tr.stations.map((s) => `${mapX(s.level3Min).toFixed(1)},${mapY(s.kilometer).toFixed(1)}`).join(' ');
                const firstStation = tr.stations[0];

                return (
                  <g key={tr.trainNumber}>
                    <polyline fill="none" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="3 3" points={schedPts} />
                    <polyline
                      fill="none"
                      stroke="#DC2626"
                      strokeWidth={tr.isPrimaryDisrupted ? 2.4 : 1.5}
                      opacity={tr.isPrimaryDisrupted ? 0.95 : 0.65}
                      points={l2Pts}
                    />
                    <polyline
                      fill="none"
                      stroke="#059669"
                      strokeWidth={tr.isPrimaryDisrupted ? 2.6 : 1.9}
                      points={l3Pts}
                    />
                    <text
                      x={mapX(firstStation.scheduledMin)}
                      y={padT - 6}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight={tr.isPrimaryDisrupted ? '800' : '600'}
                      fill={tr.isPrimaryDisrupted ? '#DC2626' : '#4B5563'}
                      fontFamily="monospace"
                    >
                      {tr.trainNumber}
                    </text>
                  </g>
                );
              })}

              {/* Primary Incident Marker */}
              {disruptionStation && (
                <g>
                  <circle
                    cx={mapX(disruptionStation.level2Min)}
                    cy={mapY(disruptionStation.kilometer)}
                    r="5.5"
                    fill="#DC2626"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                </g>
              )}

              <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#9CA3AF" strokeWidth="1.2" />
              <text
                x={padL + plotW / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#111827"
              >
                Dispatch Time (CET HH:MM)
              </text>
            </svg>
          </div>

          <div className="legend-strip" style={{ borderTop: '1px solid #D8DCE2', borderBottom: 'none', marginTop: 10 }}>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#9CA3AF' }} />
              {t.timetable.legendScheduled}
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#DC2626' }} />
              {t.timetable.legendL2Delayed}
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#059669' }} />
              {t.timetable.legendL3Recovered}
            </span>
          </div>

          <div className="metrics-grid-4" style={{ padding: '14px 0 0' }}>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.timetable.knockOnL2}</div>
              <div className="metric-tile-val tabular" style={{ color: '#DC2626' }}>
                {timetable.totalKnockOnDelayL2Min.toFixed(1)} min
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.timetable.knockOnL3}</div>
              <div className="metric-tile-val tabular" style={{ color: '#059669' }}>
                {timetable.totalKnockOnDelayL3Min.toFixed(1)} min
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.timetable.slaL2}</div>
              <div className="metric-tile-val tabular">{timetable.punctualitySlaL2Percent.toFixed(1)}%</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.timetable.slaL3}</div>
              <div className="metric-tile-val tabular" style={{ color: '#059669' }}>
                {timetable.punctualitySlaL3Percent.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <h3 className="panel-title">{t.timetable.maTableTitle}</h3>
          <span className="status-chip chip-cobalt">{railMl.rbcCenterId}</span>
        </div>
        <div className="table-scroll">
          <table className="swiss-table tabular">
            <thead>
              <tr>
                <th>{t.timetable.colTrain}</th>
                <th>{t.timetable.colNid}</th>
                <th>{t.timetable.colPos}</th>
                <th>{t.timetable.colSpeed}</th>
                <th>{t.timetable.colEoa}</th>
                <th>{t.timetable.colRegen}</th>
                <th>{t.timetable.colStatus}</th>
              </tr>
            </thead>
            <tbody>
              {railMl.movementAuthorities.map((ma) => (
                <tr key={ma.trainNumber}>
                  <td style={{ fontWeight: 700 }}>{ma.trainNumber}</td>
                  <td>{ma.nidEngine}</td>
                  <td>km {ma.positionKm.toFixed(1)}</td>
                  <td>
                    {ma.currentSpeedKmh.toFixed(0)} / {ma.permittedSpeedKmh.toFixed(0)} km/h
                  </td>
                  <td>{ma.distanceToEoaM.toFixed(0)} m</td>
                  <td style={{ color: ma.regenCatenaryKw > 0 ? '#059669' : '#6B7280', fontWeight: 700 }}>
                    {ma.regenCatenaryKw > 0 ? `+${(ma.regenCatenaryKw / 1000).toFixed(2)} MW` : '0.00 MW'}
                  </td>
                  <td>
                    <span className={`status-chip ${ma.regenCatenaryKw > 0 ? 'chip-amber' : 'chip-emerald'}`}>
                      {ma.supervisionStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">{t.timetable.exportHeading}</h3>
            <p className="panel-subtitle tabular">
              {t.timetable.checksumLabel}: {railMl.checksumSha256.slice(0, 24)}...
            </p>
          </div>
          <div className="action-row">
            <button type="button" className="primary-btn" onClick={handleCopy}>
              {copied ? t.timetable.copied : t.timetable.copyJson}
            </button>
            <button type="button" className="secondary-btn" onClick={handleDownload}>
              {t.timetable.downloadJson}
            </button>
          </div>
        </div>
        <div className="panel-body">
          <pre className="code-preview">{jsonPayload}</pre>
        </div>
      </section>
    </div>
  );
}
