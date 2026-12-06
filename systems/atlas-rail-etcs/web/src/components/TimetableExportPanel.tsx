import { useMemo, useState } from 'react';
import { encodeReplayToken } from '../engine/deterministicReplayCodec';
import { formatMinutesAsClock } from '../engine/etcsEngine';
import { generateCorridorGeoJson, generateRailMl32Xml } from '../engine/exportGenerators';
import type {
  BrakingCurveResponse,
  CorridorCapacityResponse,
  InjectedIncident,
  RailMlExportResponse,
  TimetableRecoveryResponse,
} from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';

interface TimetableExportPanelProps {
  readonly mode: 'timetable' | 'export';
  readonly timetable: TimetableRecoveryResponse;
  readonly railMl: RailMlExportResponse;
  readonly braking: BrakingCurveResponse;
  readonly capacity: CorridorCapacityResponse;
  readonly activeIncident: InjectedIncident | null;
  readonly t: TranslationDictionary;
}

type ExportFormat = 'xml' | 'json' | 'geojson';

export default function TimetableExportPanel({
  mode,
  timetable,
  railMl,
  braking,
  capacity,
  activeIncident,
  t,
}: TimetableExportPanelProps) {
  const [exportFormat, setExportFormat] = useState<ExportFormat>('xml');
  const [copied, setCopied] = useState(false);
  const [replayCopied, setReplayCopied] = useState(false);
  const [replayDigest, setReplayDigest] = useState<string | null>(null);

  const exportPayload = useMemo(() => {
    if (exportFormat === 'xml') {
      return generateRailMl32Xml(railMl, braking, capacity, activeIncident);
    }
    if (exportFormat === 'geojson') {
      return JSON.stringify(generateCorridorGeoJson(railMl, braking, capacity, activeIncident), null, 2);
    }
    return JSON.stringify(railMl, null, 2);
  }, [exportFormat, railMl, braking, capacity, activeIncident]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportPayload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleCopyReplayUrl = async () => {
    try {
      const encoded = await encodeReplayToken({
        appId: 'atlas-rail-etcs',
        seed: 20260801,
        stepCount: railMl.movementAuthorities.length,
        params: {
          trainId: braking.trainId,
          etcsLevel: railMl.etcsLevel,
          cruiseSpeedKmh: braking.cruiseSpeedKmh,
          targetSpeedKmh: braking.targetSpeedKmh,
          gradePermille: braking.gradePermille,
          adhesionMode: braking.adhesionMode,
          serviceBrakeM: Math.round(braking.serviceBrakingDistanceM * 10) / 10,
          l3Tph: Math.round(capacity.l3TrainsPerHour * 100) / 100,
        },
      });
      setReplayDigest(encoded.digestHex);
      if (typeof window !== 'undefined') {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('replay', encoded.token);
        window.history.replaceState(null, '', nextUrl.toString());
        await navigator.clipboard?.writeText(nextUrl.toString());
      }
      setReplayCopied(true);
      window.setTimeout(() => setReplayCopied(false), 2000);
    } catch {
      setReplayCopied(false);
    }
  };

  const handleDownload = () => {
    const ext = exportFormat === 'xml' ? 'railml.xml' : exportFormat === 'geojson' ? 'gotthard.geojson' : 'packet15.json';
    const mime = exportFormat === 'xml' ? 'application/xml;charset=utf-8' : 'application/json;charset=utf-8';
    const blob = new Blob([exportPayload], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `atlas-rail-${railMl.etcsLevel.toLowerCase()}-${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (mode === 'timetable') {
    const width = 460;
    const height = 225;
    const padL = 56;
    const padR = 14;
    const padT = 18;
    const padB = 30;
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
    const stepMin = spanTime > 65 ? 20 : 15;
    for (let m = minTime; m <= maxTime; m += stepMin) {
      timeTicks.push(m);
    }

    const disruptedTrain = timetable.trains.find((tr) => tr.isPrimaryDisrupted);
    const disruptionStation = disruptedTrain?.stations.find((st) => st.stationCode === timetable.disruptionStationCode);

    return (
      <div className="drawer-stack" data-testid="panel-timetable">
        <section className="drawer-card">
          <div className="drawer-card-head">
            <div>
              <h3 className="drawer-card-title">{t.timetable.heading}</h3>
              <p className="drawer-card-sub">{t.timetable.subtitle}</p>
            </div>
            <span className="status-chip chip-emerald">-{timetable.delayReductionPercent.toFixed(1)}%</span>
          </div>

          <div className="chart-box">
            <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label={t.timetable.mareyTitle}>
              <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
              {timetable.corridorStations.map((st) => {
                const y = mapY(st.kilometer);
                return (
                  <g key={st.code}>
                    <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#D8DCE2" strokeWidth="1" />
                    <text x={padL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fontWeight="700" fill="#111827" fontFamily="monospace">
                      {st.code} {st.kilometer}k
                    </text>
                  </g>
                );
              })}

              {timeTicks.map((m) => {
                const x = mapX(m);
                return (
                  <g key={m}>
                    <line x1={x} y1={padT} x2={x} y2={height - padB} stroke="#EEF1F5" strokeWidth="1" />
                    <text x={x} y={height - padB + 14} textAnchor="middle" fontSize="9" fill="#4B5563" fontFamily="monospace">
                      {formatMinutesAsClock(m).slice(0, 5)}
                    </text>
                  </g>
                );
              })}

              {timetable.trains.map((tr) => {
                const schedPts = tr.stations.map((s) => `${mapX(s.scheduledMin).toFixed(1)},${mapY(s.kilometer).toFixed(1)}`).join(' ');
                const l2Pts = tr.stations.map((s) => `${mapX(s.level2Min).toFixed(1)},${mapY(s.kilometer).toFixed(1)}`).join(' ');
                const l3Pts = tr.stations.map((s) => `${mapX(s.level3Min).toFixed(1)},${mapY(s.kilometer).toFixed(1)}`).join(' ');
                return (
                  <g key={tr.trainNumber}>
                    <polyline fill="none" stroke="#9CA3AF" strokeWidth="1" strokeDasharray="3 3" points={schedPts} />
                    <polyline fill="none" stroke="#DC2626" strokeWidth={tr.isPrimaryDisrupted ? 2.1 : 1.3} opacity={tr.isPrimaryDisrupted ? 0.95 : 0.6} points={l2Pts} />
                    <polyline fill="none" stroke="#059669" strokeWidth={tr.isPrimaryDisrupted ? 2.3 : 1.6} points={l3Pts} />
                  </g>
                );
              })}

              {disruptionStation && (
                <circle
                  cx={mapX(disruptionStation.level2Min)}
                  cy={mapY(disruptionStation.kilometer)}
                  r="4.8"
                  fill="#DC2626"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
              )}

              <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#9CA3AF" strokeWidth="1" />
            </svg>
          </div>

          <div className="mini-legend">
            <span><i style={{ backgroundColor: '#9CA3AF' }} />{t.timetable.legendScheduled}</span>
            <span><i style={{ backgroundColor: '#DC2626' }} />{t.timetable.legendL2Delayed}</span>
            <span><i style={{ backgroundColor: '#059669' }} />{t.timetable.legendL3Recovered}</span>
          </div>
        </section>

        <section className="drawer-card">
          <div className="metrics-grid-2">
            <div className="metric-tile">
              <div className="metric-tile-label">{t.timetable.knockOnL2}</div>
              <div className="metric-tile-val tabular crimson">{timetable.totalKnockOnDelayL2Min.toFixed(1)} min</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.timetable.knockOnL3}</div>
              <div className="metric-tile-val tabular emerald">{timetable.totalKnockOnDelayL3Min.toFixed(1)} min</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.timetable.slaL2}</div>
              <div className="metric-tile-val tabular">{timetable.punctualitySlaL2Percent.toFixed(1)}%</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.timetable.slaL3}</div>
              <div className="metric-tile-val tabular emerald">{timetable.punctualitySlaL3Percent.toFixed(1)}%</div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="drawer-stack" data-testid="panel-export">
      <section className="drawer-card">
        <div className="drawer-card-head">
          <div>
            <h3 className="drawer-card-title">{t.exportLab.heading}</h3>
            <p className="drawer-card-sub tabular">
              {t.exportLab.checksumLabel}: {(replayDigest ?? railMl.checksumSha256).slice(0, 20)}...
            </p>
          </div>
          <button
            type="button"
            className="primary-btn-sm"
            onClick={() => window.print()}
            data-testid="btn-print-audit"
          >
            {t.exportLab.printPdf}
          </button>
        </div>

        <div className="segmented-triple" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`seg-btn ${exportFormat === 'xml' ? 'active-cobalt' : ''}`}
            onClick={() => setExportFormat('xml')}
            data-testid="btn-fmt-xml"
          >
            {t.exportLab.tabXml}
          </button>
          <button
            type="button"
            className={`seg-btn ${exportFormat === 'json' ? 'active-cobalt' : ''}`}
            onClick={() => setExportFormat('json')}
            data-testid="btn-fmt-json"
          >
            {t.exportLab.tabJson}
          </button>
          <button
            type="button"
            className={`seg-btn ${exportFormat === 'geojson' ? 'active-cobalt' : ''}`}
            onClick={() => setExportFormat('geojson')}
            data-testid="btn-fmt-geojson"
          >
            {t.exportLab.tabGeoJson}
          </button>
        </div>

        <div className="action-row" style={{ marginBottom: 8 }}>
          <button type="button" className="primary-btn-sm" onClick={handleCopy} data-testid="btn-copy-export">
            {copied ? t.exportLab.copied : t.exportLab.copyBtn}
          </button>
          <button type="button" className="secondary-btn-sm" onClick={handleCopyReplayUrl} data-testid="btn-copy-replay">
            {replayCopied ? t.exportLab.replayCopied : t.exportLab.copyReplayUrl}
          </button>
          <button type="button" className="secondary-btn-sm" onClick={handleDownload} data-testid="btn-download-export">
            {t.exportLab.downloadBtn}
          </button>
        </div>

        <pre className="code-preview" data-testid="export-payload-preview">{exportPayload}</pre>
      </section>

      <section className="drawer-card">
        <div className="drawer-card-head">
          <h3 className="drawer-card-title">{t.exportLab.maTableTitle}</h3>
          <span className="status-chip chip-cobalt">{railMl.rbcCenterId}</span>
        </div>
        <div className="table-scroll">
          <table className="swiss-table tabular">
            <thead>
              <tr>
                <th>{t.exportLab.colTrain}</th>
                <th>{t.exportLab.colPos}</th>
                <th>{t.exportLab.colSpeed}</th>
                <th>{t.exportLab.colRegen}</th>
              </tr>
            </thead>
            <tbody>
              {railMl.movementAuthorities.map((ma) => (
                <tr key={ma.trainNumber}>
                  <td style={{ fontWeight: 700 }}>{ma.trainNumber}</td>
                  <td>{ma.positionKm.toFixed(1)}</td>
                  <td>{ma.currentSpeedKmh.toFixed(0)}/{ma.permittedSpeedKmh.toFixed(0)}</td>
                  <td className={ma.regenCatenaryKw > 0 ? 'emerald' : ''} style={{ fontWeight: 700 }}>
                    {ma.regenCatenaryKw > 0 ? `+${(ma.regenCatenaryKw / 1000).toFixed(1)}MW` : '0.0'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
