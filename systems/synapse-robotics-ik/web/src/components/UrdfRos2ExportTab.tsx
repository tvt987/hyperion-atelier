import React, { useMemo, useState } from 'react';
import type {
  RoboticsScenarioInput,
  UrdfRos2ExportBundle,
} from '../engine/roboticsEngine';
import type { Translations } from '../i18n/translations';

interface UrdfRos2ExportTabProps {
  input: RoboticsScenarioInput;
  exportBundle: UrdfRos2ExportBundle;
  onUpdateInput: (patch: Partial<RoboticsScenarioInput>) => void;
  t: Translations;
}

type ExportView = 'urdf' | 'ros2' | 'api';

const UrdfRos2ExportTab: React.FC<UrdfRos2ExportTabProps> = ({
  input,
  exportBundle,
  onUpdateInput,
  t,
}) => {
  const [view, setView] = useState<ExportView>('urdf');
  const [copied, setCopied] = useState(false);

  const curlSnippet = useMemo(() => {
    const payload = JSON.stringify(
      {
        target_position: input.targetPosition,
        target_euler_deg: input.targetEulerDeg,
        solver_mode: input.solverMode,
        damping: input.damping,
        orientation_weight: input.orientationWeight,
      },
      null,
      2
    );
    return [
      '# Solve 6-DOF Inverse Kinematics via Synapse FastAPI Service (port 8062)',
      'curl -X POST http://127.0.0.1:8062/api/v1/solve-ik \\',
      '  -H "Content-Type: application/json" \\',
      `  -d '${payload}'`,
    ].join('\n');
  }, [input]);

  const activeText =
    view === 'urdf'
      ? exportBundle.urdfXml
      : view === 'ros2'
        ? exportBundle.ros2MoveitJson
        : curlSnippet;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rob-analytics-grid">
      <section className="rob-card rob-full-span" aria-label={t.exportTab.title}>
        <div className="rob-viewport-toolbar">
          <div>
            <h2 className="rob-card-title">{t.exportTab.title}</h2>
            <p className="rob-card-sub">{t.exportTab.subtitle}</p>
          </div>
          <div className="rob-btn-group">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
              <span>{t.exportTab.robotNameLabel}:</span>
              <input
                type="text"
                className="rob-input"
                value={input.robotName}
                onChange={(e) => onUpdateInput({ robotName: e.target.value })}
                aria-label={t.exportTab.robotNameLabel}
              />
            </label>
          </div>
        </div>

        <div className="rob-viewport-toolbar" style={{ marginTop: 12 }}>
          <div className="rob-btn-group">
            <button
              type="button"
              className={`rob-tool-btn ${view === 'urdf' ? 'active' : ''}`}
              onClick={() => setView('urdf')}
            >
              {t.exportTab.tabUrdf}
            </button>
            <button
              type="button"
              className={`rob-tool-btn ${view === 'ros2' ? 'active' : ''}`}
              onClick={() => setView('ros2')}
            >
              {t.exportTab.tabRos2}
            </button>
            <button
              type="button"
              className={`rob-tool-btn ${view === 'api' ? 'active' : ''}`}
              onClick={() => setView('api')}
            >
              {t.exportTab.tabApi}
            </button>
          </div>

          <div className="rob-btn-group">
            <button type="button" className="rob-tool-btn" onClick={handleCopy}>
              {copied ? t.exportTab.copiedBtn : t.exportTab.copyBtn}
            </button>
            <button
              type="button"
              className="rob-tool-btn primary"
              onClick={() =>
                triggerDownload(
                  exportBundle.urdfXml,
                  `${exportBundle.robotName}.urdf`,
                  'application/xml'
                )
              }
            >
              {t.exportTab.downloadUrdf}
            </button>
            <button
              type="button"
              className="rob-tool-btn"
              onClick={() =>
                triggerDownload(
                  exportBundle.ros2MoveitJson,
                  `${exportBundle.robotName}_moveit_trajectory.json`,
                  'application/json'
                )
              }
            >
              {t.exportTab.downloadRos2}
            </button>
          </div>
        </div>

        <pre className="rob-code-pre">{activeText}</pre>
      </section>

      <section className="rob-card rob-full-span" aria-label={t.exportTab.dhTableTitle}>
        <h3 className="rob-card-title">{t.exportTab.dhTableTitle}</h3>
        <div className="rob-table-wrap" style={{ marginTop: 10 }}>
          <table className="rob-table">
            <thead>
              <tr>
                <th>{t.exportTab.dhJoint}</th>
                <th>{t.exportTab.dhRosName}</th>
                <th>{t.exportTab.dhA}</th>
                <th>{t.exportTab.dhD}</th>
                <th>{t.exportTab.dhAlpha}</th>
                <th>{t.exportTab.dhLimits}</th>
                <th>{t.exportTab.dhPeak}</th>
                <th>{t.exportTab.dhMass}</th>
              </tr>
            </thead>
            <tbody>
              {exportBundle.dhTable.map((row) => (
                <tr key={row.joint}>
                  <td className="mono">{row.joint}</td>
                  <td className="mono">{row.rosName}</td>
                  <td className="mono">{row.aM.toFixed(3)}</td>
                  <td className="mono">{row.dM.toFixed(3)}</td>
                  <td className="mono">{row.alphaDeg.toFixed(1)}</td>
                  <td className="mono">
                    [{row.limitDeg[0]}, {row.limitDeg[1]}]
                  </td>
                  <td className="mono">{row.peakTorqueNm.toFixed(1)}</td>
                  <td className="mono">{row.linkMassKg.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default UrdfRos2ExportTab;
