import IdentityChartsSvg from "./IdentityChartsSvg";
import type { BreachSimulationResponse, SvidRotationResponse } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface BreachBlastRadiusTabProps {
  simulation: BreachSimulationResponse;
  svidRotation: SvidRotationResponse;
  t: TranslationPack;
}

function formatUsd(amount: number): string {
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(2)}M`;
  }
  if (amount >= 1_000) {
    return `$${Math.round(amount / 1_000)}K`;
  }
  return `$${amount.toFixed(0)}`;
}

export default function BreachBlastRadiusTab({
  simulation,
  svidRotation,
  t,
}: BreachBlastRadiusTabProps) {
  return (
    <div className="tab-stack">
      <div className="section-intro vault-card">
        <div>
          <h2>{t.breach.title}</h2>
          <p className="muted-copy">{t.breach.subtitle}</p>
        </div>
        <div className="svid-fingerprint-box">
          <span className="mono-label">ACTIVE SVID SAMPLE</span>
          <code className="mono-text">{svidRotation.sampleSvid.spiffeId}</code>
          <span className="mono-sub">
            {svidRotation.sampleSvid.signatureAlgorithm} | TTL{" "}
            {svidRotation.sampleSvid.x509TtlSeconds}s | Renew{" "}
            {svidRotation.sampleSvid.renewalTriggerSeconds}s | SHA{" "}
            {svidRotation.sampleSvid.serialFingerprint}
          </span>
        </div>
      </div>

      {/* Dual Analytical SVG Charts */}
      <IdentityChartsSvg simulation={simulation} svidRotation={svidRotation} t={t} />

      {/* NIST SP 800-63B Phishing Resistance Table */}
      <section className="vault-card">
        <div className="card-header-row">
          <h3>{t.breach.phishingTableTitle}</h3>
          <span className="metric-pill pill-navy">FIDO2 / WebAuthn AAL3 Benchmark</span>
        </div>

        <div className="table-scroll-wrap">
          <table className="vault-table">
            <thead>
              <tr>
                <th>{t.breach.colMethod}</th>
                <th>{t.breach.colNist}</th>
                <th>{t.breach.colPhishing}</th>
                <th>{t.breach.colAitm}</th>
                <th>{t.breach.colOriginBound}</th>
              </tr>
            </thead>
            <tbody>
              {svidRotation.authMethodComparison.map((method) => {
                const isSelected = method.methodId === simulation.authMethod;
                return (
                  <tr
                    key={method.methodId}
                    className={isSelected ? "selected-row" : undefined}
                  >
                    <td>
                      <strong>{method.label}</strong>
                      <div className="table-subtext">{method.cryptographicMechanism}</div>
                    </td>
                    <td className="mono-text">{method.nistAalLevel}</td>
                    <td>
                      <div className="score-bar-cell">
                        <span className="mono-text">{method.phishingResistanceScore.toFixed(1)}</span>
                        <div className="mini-bar-track">
                          <div
                            className="mini-bar-fill"
                            style={{
                              width: `${method.phishingResistanceScore}%`,
                              backgroundColor:
                                method.phishingResistanceScore >= 90
                                  ? "#047857"
                                  : method.phishingResistanceScore >= 40
                                    ? "#B45309"
                                    : "#DC2626",
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="mono-text">{method.aitmProxyResistancePercent.toFixed(1)}%</td>
                    <td>
                      <span
                        className={`origin-pill ${
                          method.cryptographicOriginBound ? "origin-yes" : "origin-no"
                        }`}
                      >
                        {method.cryptographicOriginBound ? t.breach.yesOrigin : t.breach.noOrigin}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Side-by-side Attack Trace & Blocked Containment Gates */}
      <div className="two-col-grid">
        <section className="vault-card">
          <div className="card-header-row">
            <h3>
              {t.breach.attackTraceTitle} ({simulation.activeMetrics.compromisedNodes.length})
            </h3>
            <span className="metric-pill pill-crimson">
              {formatUsd(simulation.activeMetrics.estimatedBreachCostUsd)} Exposure
            </span>
          </div>

          <div className="table-scroll-wrap compact-list-scroll">
            <table className="vault-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Hop</th>
                  <th>Attack Path</th>
                  <th>Impact</th>
                </tr>
              </thead>
              <tbody>
                {simulation.activeMetrics.compromisedNodes.map((node) => (
                  <tr key={node.nodeId}>
                    <td>
                      <span className="mono-text">{node.nodeId}</span>
                      {node.isCrownJewel && <span className="crown-tag">CROWN</span>}
                    </td>
                    <td className="mono-text">{node.hopDistance}</td>
                    <td className="mono-text path-cell">{node.attackPath.join(" -> ")}</td>
                    <td className="mono-text">{formatUsd(node.riskImpactUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="vault-card">
          <div className="card-header-row">
            <h3>
              {t.breach.blockedGatesTitle} ({simulation.activeMetrics.blockedEdges.length})
            </h3>
            <span className="metric-pill pill-emerald">
              Containment: {simulation.activeMetrics.meanContainmentSeconds < 60
                ? `${simulation.activeMetrics.meanContainmentSeconds.toFixed(1)}s`
                : `${Math.round(simulation.activeMetrics.meanContainmentSeconds / 86400)}d`}
            </span>
          </div>

          {simulation.activeMetrics.blockedEdges.length === 0 ? (
            <div className="alert-flat-vpn">{t.scene.noBlockedFlatVpn}</div>
          ) : (
            <div className="table-scroll-wrap compact-list-scroll">
              <table className="vault-table">
                <thead>
                  <tr>
                    <th>Blocked Hop</th>
                    <th>Gate</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {simulation.activeMetrics.blockedEdges.map((b) => (
                    <tr key={`${b.from}-${b.to}`}>
                      <td className="mono-text">
                        {b.from} -&gt; {b.to}
                      </td>
                      <td>
                        <span className="gate-chip">{b.policyGate}</span>
                      </td>
                      <td className="reason-cell">{b.blockReason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
