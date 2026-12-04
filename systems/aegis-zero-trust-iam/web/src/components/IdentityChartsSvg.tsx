import type { BreachSimulationResponse, SvidRotationResponse } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface IdentityChartsSvgProps {
  simulation: BreachSimulationResponse;
  svidRotation: SvidRotationResponse;
  t: TranslationPack;
}

export default function IdentityChartsSvg({
  simulation,
  svidRotation,
  t,
}: IdentityChartsSvgProps) {
  const flatAssets = simulation.flatVpnBaseline.reachableAssets;
  const ztAssets = simulation.zeroTrustComparison.reachableAssets;
  const totalAssets = simulation.flatVpnBaseline.totalInfrastructureAssets;

  const flatCrown = simulation.flatVpnBaseline.reachableCrownJewels;
  const ztCrown = simulation.zeroTrustComparison.reachableCrownJewels;
  const totalCrown = simulation.flatVpnBaseline.totalCrownJewels;

  // Log-scale bar calculation for 15m vs 60m vs 24h (1440m) vs 90d (129600m)
  const profiles = svidRotation.exposureProfiles.slice(0, 4);
  const maxLog = Math.log10(129_600 + 10);

  return (
    <div className="charts-grid">
      {/* Chart 1: Reachable Asset Blast Radius Comparison */}
      <section className="vault-card chart-card">
        <div className="card-header-row">
          <h3>{t.breach.blastChartTitle}</h3>
          <span className="metric-pill pill-emerald">
            -{simulation.totalAssetReductionPercent.toFixed(1)}% Assets | -
            {simulation.crownJewelReductionPercent.toFixed(1)}% Crown Jewels
          </span>
        </div>

        <svg
          viewBox="0 0 560 230"
          className="analytical-svg"
          role="img"
          aria-label={t.breach.blastChartTitle}
        >
          <rect x="0" y="0" width="560" height="230" fill="#FFFFFF" rx="8" />

          {/* Grid lines */}
          {[0, 25, 50, 75, 100].map((pct) => {
            const x = 158 + (pct / 100) * 355;
            return (
              <g key={pct}>
                <line
                  x1={x}
                  y1="26"
                  x2={x}
                  y2="196"
                  stroke="#E2E8F0"
                  strokeDasharray={pct === 0 ? undefined : "3 3"}
                />
                <text
                  x={x}
                  y="214"
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="#64748B"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pct}%
                </text>
              </g>
            );
          })}

          {/* Group 1: Total Infrastructure Assets */}
          <text
            x="148"
            y="54"
            textAnchor="end"
            fontSize="11.5"
            fontWeight="600"
            fill="#0F172A"
          >
            {t.breach.assetsReached}
          </text>
          <text x="148" y="69" textAnchor="end" fontSize="10" fill="#64748B">
            {t.breach.flatVpnLabel}
          </text>
          <rect
            x="158"
            y="42"
            width={Math.max(8, (flatAssets / totalAssets) * 355)}
            height="20"
            rx="4"
            fill="#DC2626"
          />
          <text
            x={164 + (flatAssets / totalAssets) * 355}
            y="56"
            fontSize="10.5"
            fontWeight="700"
            fill="#DC2626"
            fontFamily="JetBrains Mono, monospace"
          >
            {flatAssets}/{totalAssets}
          </text>

          <text x="148" y="96" textAnchor="end" fontSize="10" fill="#047857">
            {t.breach.zeroTrustLabel}
          </text>
          <rect
            x="158"
            y="72"
            width={Math.max(8, (ztAssets / totalAssets) * 355)}
            height="20"
            rx="4"
            fill="#047857"
          />
          <text
            x={166 + Math.max(8, (ztAssets / totalAssets) * 355)}
            y="86"
            fontSize="10.5"
            fontWeight="700"
            fill="#047857"
            fontFamily="JetBrains Mono, monospace"
          >
            {ztAssets}/{totalAssets} (-{simulation.totalAssetReductionPercent.toFixed(1)}%)
          </text>

          {/* Group 2: Crown-Jewel Vaults */}
          <text
            x="148"
            y="140"
            textAnchor="end"
            fontSize="11.5"
            fontWeight="600"
            fill="#0F172A"
          >
            {t.breach.crownJewelsReached}
          </text>
          <text x="148" y="155" textAnchor="end" fontSize="10" fill="#64748B">
            {t.breach.flatVpnLabel}
          </text>
          <rect
            x="158"
            y="128"
            width={Math.max(8, (flatCrown / totalCrown) * 355)}
            height="20"
            rx="4"
            fill="#B91C1C"
          />
          <text
            x={164 + (flatCrown / totalCrown) * 355}
            y="142"
            fontSize="10.5"
            fontWeight="700"
            fill="#B91C1C"
            fontFamily="JetBrains Mono, monospace"
          >
            {flatCrown}/{totalCrown}
          </text>

          <text x="148" y="182" textAnchor="end" fontSize="10" fill="#0D9488">
            {t.breach.zeroTrustLabel}
          </text>
          <rect
            x="158"
            y="158"
            width={Math.max(6, (ztCrown / totalCrown) * 355)}
            height="20"
            rx="4"
            fill="#0D9488"
          />
          <text
            x={166 + Math.max(6, (ztCrown / totalCrown) * 355)}
            y="172"
            fontSize="10.5"
            fontWeight="700"
            fill="#0D9488"
            fontFamily="JetBrains Mono, monospace"
          >
            {ztCrown}/{totalCrown} (-{simulation.crownJewelReductionPercent.toFixed(1)}%)
          </text>
        </svg>
      </section>

      {/* Chart 2: SPIFFE SVID Rotation Exposure Window (Log-Scale + Exploitation Hazard) */}
      <section className="vault-card chart-card">
        <div className="card-header-row">
          <h3>{t.breach.svidChartTitle}</h3>
          <span className="metric-pill pill-teal">
            {svidRotation.activeReductionFactorVsStatic.toLocaleString()}x Narrower Window
          </span>
        </div>

        <svg
          viewBox="0 0 560 230"
          className="analytical-svg"
          role="img"
          aria-label={t.breach.svidChartTitle}
        >
          <rect x="0" y="0" width="560" height="230" fill="#FFFFFF" rx="8" />

          {profiles.map((profile, idx) => {
            const y = 26 + idx * 46;
            const logRatio = Math.log10(profile.ttlMinutes + 10) / maxLog;
            const barWidth = Math.max(24, Math.min(300, logRatio * 300));
            const color =
              profile.riskTier === "ZERO-TRUST-OPTIMAL"
                ? "#047857"
                : profile.riskTier === "LOW-EXPOSURE"
                  ? "#0D9488"
                  : profile.riskTier === "ELEVATED"
                    ? "#B45309"
                    : "#DC2626";
            const ttlText =
              profile.ttlMinutes >= 1440
                ? `${Math.round(profile.ttlMinutes / 1440)}d`
                : profile.ttlMinutes >= 60
                  ? `${Math.round(profile.ttlMinutes / 60)}h`
                  : `${profile.ttlMinutes}m`;

            return (
              <g key={profile.profileId}>
                <text
                  x="156"
                  y={y + 13}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="600"
                  fill="#0F172A"
                >
                  {profile.label}
                </text>
                <text
                  x="156"
                  y={y + 27}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="#64748B"
                  fontFamily="JetBrains Mono, monospace"
                >
                  P(exploit): {profile.exploitationProbabilityPercent.toFixed(1)}%
                </text>

                <rect x="166" y={y + 4} width="300" height="22" rx="4" fill="#F1F5F9" />
                <rect x="166" y={y + 4} width={barWidth} height="22" rx="4" fill={color} />

                <text
                  x={172 + barWidth}
                  y={y + 19}
                  fontSize="10.5"
                  fontWeight="700"
                  fill={color}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {ttlText} ({profile.rotationsPerDay >= 1 ? `${profile.rotationsPerDay}/d` : "static"})
                </text>
              </g>
            );
          })}

          <text
            x="166"
            y="218"
            fontSize="10"
            fill="#64748B"
            fontFamily="JetBrains Mono, monospace"
          >
            Log10 TTL Exposure Scale | Renewal at 50% TTL | Attacker Median Pivot = 45m
          </text>
        </svg>
      </section>
    </div>
  );
}
