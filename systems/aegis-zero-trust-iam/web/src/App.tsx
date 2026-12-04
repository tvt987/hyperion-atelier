import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { simulateBreach } from "./engine/breachGraphTwin";
import { ENTERPRISE_NODES } from "./engine/presets";
import { evaluateSvidRotation } from "./engine/spiffeAuthTwin";
import type {
  ArchitectureMode,
  AuthMethodId,
  CameraPreset,
  RelationTuple,
} from "./engine/types";
import { TRANSLATIONS, type Locale } from "./i18n/translations";

const IdentityGraph3D = lazy(() => import("./components/IdentityGraph3D"));
const ZanzibarRebacTab = lazy(() => import("./components/ZanzibarRebacTab"));
const BreachBlastRadiusTab = lazy(() => import("./components/BreachBlastRadiusTab"));
const PolicyExportTab = lazy(() => import("./components/PolicyExportTab"));

type ActiveTab = 1 | 2 | 3 | 4;

const EDGE_IDENTITIES = ENTERPRISE_NODES.filter((n) => n.ring === 0);

function formatCompactUsd(amount: number): string {
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `$${Math.round(amount / 1_000)}K`;
  return `$${amount.toFixed(0)}`;
}

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<ActiveTab>(1);
  const [breachActive, setBreachActive] = useState<boolean>(true);
  const [compromisedId, setCompromisedId] = useState<string>("user:dave");
  const [architectureMode, setArchitectureMode] = useState<ArchitectureMode>(
    "zero-trust-spiffe-rebac"
  );
  const [authMethod, setAuthMethod] = useState<AuthMethodId>("sms-otp");
  const [svidTtlMinutes, setSvidTtlMinutes] = useState<number>(15);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("graph");
  const [cameraResetNonce, setCameraResetNonce] = useState<number>(0);
  const [customTuples, setCustomTuples] = useState<RelationTuple[]>([]);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  const t = TRANSLATIONS[locale];

  const simulation = useMemo(
    () =>
      simulateBreach({
        compromisedIdentityId: compromisedId,
        architectureMode,
        authMethod,
        svidTtlMinutes,
        requireMtls: architectureMode !== "flat-vpn",
        enforceRebac: architectureMode === "zero-trust-spiffe-rebac",
        enforcePasskeyStepUp: architectureMode === "zero-trust-spiffe-rebac",
        customTuples,
      }),
    [compromisedId, architectureMode, authMethod, svidTtlMinutes, customTuples]
  );

  const svidRotation = useMemo(
    () =>
      evaluateSvidRotation({
        activeSvidTtlMinutes: svidTtlMinutes,
        staticKeyTtlDays: 90,
        attackerMedianPivotMinutes: 45,
      }),
    [svidTtlMinutes]
  );

  const handleResetCamera = useCallback(() => {
    setCameraPreset("graph");
    setCameraResetNonce((n) => n + 1);
  }, []);

  const handleAddTuple = useCallback((tuple: RelationTuple) => {
    setCustomTuples((prev) => [...prev, tuple]);
  }, []);

  const handleResetTuples = useCallback(() => {
    setCustomTuples([]);
  }, []);

  // VIP Pro Studio Keyboard Shortcuts (1-4, Space, R, L, ?, Esc) — strictly input-guarded
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      if (e.key === "1") {
        setActiveTab(1);
      } else if (e.key === "2") {
        setActiveTab(2);
      } else if (e.key === "3") {
        setActiveTab(3);
      } else if (e.key === "4") {
        setActiveTab(4);
      } else if (e.code === "Space") {
        e.preventDefault();
        setBreachActive((prev) => !prev);
      } else if (e.key === "r" || e.key === "R") {
        handleResetCamera();
      } else if (e.key === "l" || e.key === "L") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
      } else if (e.key === "?") {
        setShowShortcuts((prev) => !prev);
      } else if (e.key === "Escape") {
        setShowShortcuts(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleResetCamera]);

  const safeCrownJewels =
    simulation.activeMetrics.totalCrownJewels -
    simulation.activeMetrics.reachableCrownJewels;

  const containmentLabel =
    simulation.activeMetrics.meanContainmentSeconds < 60
      ? `${simulation.activeMetrics.meanContainmentSeconds.toFixed(1)}s`
      : simulation.activeMetrics.meanContainmentSeconds < 86_400
        ? `${Math.round(simulation.activeMetrics.meanContainmentSeconds / 3600)}h`
        : `${Math.round(simulation.activeMetrics.meanContainmentSeconds / 86_400)}d`;

  return (
    <div className="aegis-shell">
      {/* Institutional Swiss Vault Header */}
      <header className="vault-header">
        <div className="brand-cluster">
          <div className="vault-emblem" aria-hidden="true">
            <svg viewBox="0 0 36 36" width="32" height="32">
              <path
                d="M18 3 L31 8.5 V18 C31 25.5 25.4 31 18 33 C10.6 31 5 25.5 5 18 V8.5 Z"
                fill="#1E3A8A"
              />
              <path
                d="M18 8.5 L25.5 11.8 V17.8 C25.5 22.5 22.2 26.2 18 27.6 C13.8 26.2 10.5 22.5 10.5 17.8 V11.8 Z"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.75"
              />
              <circle cx="18" cy="17.5" r="3.4" fill="#047857" stroke="#FFFFFF" strokeWidth="1.5" />
            </svg>
          </div>
          <div className="brand-text">
            <div className="brand-title-row">
              <h1>{t.brandTitle}</h1>
              <span className="vault-tag">{t.vaultBadge}</span>
            </div>
            <p className="brand-subtitle">{t.brandSubtitle}</p>
          </div>
        </div>

        <div className="header-actions">
          <div className="lang-switch" role="group" aria-label="Language switcher">
            <button
              type="button"
              className={`lang-btn ${locale === "en" ? "active" : ""}`}
              onClick={() => setLocale("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${locale === "vi" ? "active" : ""}`}
              onClick={() => setLocale("vi")}
            >
              VI
            </button>
          </div>
          <button
            type="button"
            className="shortcut-trigger-btn"
            onClick={() => setShowShortcuts((prev) => !prev)}
            aria-label={t.shortcuts.openHelp}
            title={t.shortcuts.openHelp}
          >
            ?
          </button>
        </div>
      </header>

      {/* Executive Swiss Telemetry KPI Strip */}
      <section className="kpi-strip" aria-label="Zero-Trust security telemetry">
        <article className="kpi-card">
          <span className="kpi-label">{t.kpis.blastReduction}</span>
          <strong className="kpi-value val-emerald">
            -{simulation.totalAssetReductionPercent.toFixed(1)}%
          </strong>
          <span className="kpi-sub mono-text">
            {simulation.zeroTrustComparison.reachableAssets}/
            {simulation.zeroTrustComparison.totalInfrastructureAssets} vs{" "}
            {simulation.flatVpnBaseline.reachableAssets}/
            {simulation.flatVpnBaseline.totalInfrastructureAssets} VPN
          </span>
        </article>

        <article className="kpi-card">
          <span className="kpi-label">{t.kpis.crownJewelsSafe}</span>
          <strong
            className={`kpi-value ${
              safeCrownJewels === simulation.activeMetrics.totalCrownJewels
                ? "val-emerald"
                : safeCrownJewels >= 9
                  ? "val-teal"
                  : "val-crimson"
            }`}
          >
            {safeCrownJewels}/{simulation.activeMetrics.totalCrownJewels}
          </strong>
          <span className="kpi-sub mono-text">
            -{simulation.crownJewelReductionPercent.toFixed(1)}% Crown Risk
          </span>
        </article>

        <article className="kpi-card">
          <span className="kpi-label">{t.kpis.svidTtl}</span>
          <strong className="kpi-value val-teal">
            {svidTtlMinutes >= 1440
              ? `${Math.round(svidTtlMinutes / 1440)}d`
              : `${svidTtlMinutes}m`}
          </strong>
          <span className="kpi-sub mono-text">
            {svidRotation.activeReductionFactorVsStatic.toLocaleString()}x vs 90d Key
          </span>
        </article>

        <article className="kpi-card">
          <span className="kpi-label">{t.kpis.passkeyScore}</span>
          <strong className="kpi-value val-navy">99.4 / 100</strong>
          <span className="kpi-sub mono-text">
            Active: {simulation.phishingResistanceScore.toFixed(1)} ({simulation.authMethod})
          </span>
        </article>

        <article className="kpi-card">
          <span className="kpi-label">{t.kpis.avoidedLoss}</span>
          <strong className="kpi-value val-emerald">
            {formatCompactUsd(simulation.avoidedLossUsd)}
          </strong>
          <span className="kpi-sub mono-text">
            Active Exposure: {formatCompactUsd(simulation.activeMetrics.estimatedBreachCostUsd)}
          </span>
        </article>

        <article className="kpi-card">
          <span className="kpi-label">{t.kpis.containmentTime}</span>
          <strong
            className={`kpi-value ${
              simulation.activeMetrics.meanContainmentSeconds < 60
                ? "val-emerald"
                : "val-crimson"
            }`}
          >
            {containmentLabel}
          </strong>
          <span className="kpi-sub mono-text">vs 212d Flat VPN Dwell</span>
        </article>
      </section>

      {/* 4-Tab Swiss Navigation */}
      <nav className="vault-tab-nav" role="tablist" aria-label="Primary console views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 1}
          className={`vault-tab-btn ${activeTab === 1 ? "active" : ""}`}
          onClick={() => setActiveTab(1)}
        >
          {t.tabs.graph3d}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 2}
          className={`vault-tab-btn ${activeTab === 2 ? "active" : ""}`}
          onClick={() => setActiveTab(2)}
        >
          {t.tabs.rebac}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 3}
          className={`vault-tab-btn ${activeTab === 3 ? "active" : ""}`}
          onClick={() => setActiveTab(3)}
        >
          {t.tabs.breach}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 4}
          className={`vault-tab-btn ${activeTab === 4 ? "active" : ""}`}
          onClick={() => setActiveTab(4)}
        >
          {t.tabs.policyExport}
        </button>
      </nav>

      {/* Main Content Stage */}
      <main className="vault-main">
        {activeTab === 1 && (
          <div className="graph-workspace-grid">
            <Suspense
              fallback={
                <div className="vault-card loading-stage">
                  Initializing 3D SPIFFE Trust Vault...
                </div>
              }
            >
              <IdentityGraph3D
                breachActive={breachActive}
                simulation={simulation}
                cameraPreset={cameraPreset}
                cameraResetNonce={cameraResetNonce}
                onCameraPresetChange={setCameraPreset}
                t={t}
              />
            </Suspense>

            {/* Interactive Breach & Containment Control Rail */}
            <aside className="vault-card control-rail">
              <button
                type="button"
                className={`breach-cta-btn ${breachActive ? "cta-restore" : "cta-inject"}`}
                onClick={() => setBreachActive((prev) => !prev)}
              >
                {breachActive ? t.scene.clearBreach : t.scene.injectStolenCred}
              </button>

              <div className="control-fields">
                <label className="field-block">
                  <span>{t.scene.compromisedIdentity}</span>
                  <select
                    value={compromisedId}
                    onChange={(e) => setCompromisedId(e.target.value)}
                  >
                    {EDGE_IDENTITIES.map((node) => (
                      <option key={node.id} value={node.id}>
                        {node.id} — {node.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field-block">
                  <span>{t.scene.architectureMode}</span>
                  <select
                    value={architectureMode}
                    onChange={(e) =>
                      setArchitectureMode(e.target.value as ArchitectureMode)
                    }
                  >
                    <option value="zero-trust-spiffe-rebac">
                      {t.scene.modeZeroTrust}
                    </option>
                    <option value="partial-rbac">{t.scene.modePartialRbac}</option>
                    <option value="flat-vpn">{t.scene.modeFlatVpn}</option>
                  </select>
                </label>

                <div className="control-row-2">
                  <label className="field-block">
                    <span>{t.scene.authFactor}</span>
                    <select
                      value={authMethod}
                      onChange={(e) => setAuthMethod(e.target.value as AuthMethodId)}
                    >
                      <option value="sms-otp">SMS OTP (18.5)</option>
                      <option value="totp">App TOTP (46.0)</option>
                      <option value="platform-passkey">Platform Passkey (97.2)</option>
                      <option value="fido2-hardware-passkey">
                        FIDO2 Hardware (99.4)
                      </option>
                      <option value="spiffe-svid">SPIFFE SVID (99.7)</option>
                    </select>
                  </label>

                  <label className="field-block">
                    <span>{t.scene.svidRotationTtl}</span>
                    <select
                      value={svidTtlMinutes}
                      onChange={(e) => setSvidTtlMinutes(Number(e.target.value))}
                    >
                      <option value={15}>15m SPIFFE</option>
                      <option value={60}>60m OIDC</option>
                      <option value={1440}>24h Cloud IAM</option>
                      <option value={129600}>90d Static Key</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="intercept-panel">
                <div className="intercept-head">
                  <h3>{t.scene.blockedEventsTitle}</h3>
                  <span className="mono-badge">
                    {simulation.activeMetrics.blockedEdges.length} BLOCKED
                  </span>
                </div>

                {simulation.activeMetrics.blockedEdges.length === 0 ? (
                  <div className="alert-flat-vpn">{t.scene.noBlockedFlatVpn}</div>
                ) : (
                  <ul className="intercept-list">
                    {simulation.activeMetrics.blockedEdges.slice(0, 6).map((edge) => (
                      <li key={`${edge.from}-${edge.to}`} className="intercept-item">
                        <div className="intercept-edge-row">
                          <span className="mono-text">
                            {edge.from} -&gt; {edge.to}
                          </span>
                          <span className="gate-chip">{edge.policyGate}</span>
                        </div>
                        <p className="intercept-reason">{edge.blockReason}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        )}

        {activeTab === 2 && (
          <Suspense
            fallback={<div className="vault-card loading-stage">Loading ReBAC Engine...</div>}
          >
            <ZanzibarRebacTab
              customTuples={customTuples}
              onAddTuple={handleAddTuple}
              onResetTuples={handleResetTuples}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === 3 && (
          <Suspense
            fallback={<div className="vault-card loading-stage">Loading Breach Analytics...</div>}
          >
            <BreachBlastRadiusTab
              simulation={simulation}
              svidRotation={svidRotation}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === 4 && (
          <Suspense
            fallback={<div className="vault-card loading-stage">Loading Policy Exporter...</div>}
          >
            <PolicyExportTab
              svidTtlMinutes={svidTtlMinutes}
              customTuples={customTuples}
              t={t}
            />
          </Suspense>
        )}
      </main>

      <footer className="vault-footer">
        <span>{t.footer.specLine}</span>
        <button
          type="button"
          className="footer-shortcut-link"
          onClick={() => setShowShortcuts(true)}
        >
          {t.footer.keyboardHint}
        </button>
      </footer>

      {/* VIP Keyboard Shortcuts Modal Overlay */}
      {showShortcuts && (
        <div
          className="shortcut-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcut-modal-title"
          onClick={() => setShowShortcuts(false)}
        >
          <div className="shortcut-modal" onClick={(e) => e.stopPropagation()}>
            <div className="shortcut-modal-header">
              <div>
                <h2 id="shortcut-modal-title">{t.shortcuts.title}</h2>
                <p className="muted-copy">{t.shortcuts.subtitle}</p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowShortcuts(false)}
              >
                {t.shortcuts.closeBtn}
              </button>
            </div>
            <ul className="shortcut-grid">
              <li>
                <kbd>1</kbd> - <kbd>4</kbd>
                <span>{t.shortcuts.tabs}</span>
              </li>
              <li>
                <kbd>Space</kbd>
                <span>{t.shortcuts.toggleBreach}</span>
              </li>
              <li>
                <kbd>R</kbd>
                <span>{t.shortcuts.resetCamera}</span>
              </li>
              <li>
                <kbd>L</kbd>
                <span>{t.shortcuts.toggleLang}</span>
              </li>
              <li>
                <kbd>?</kbd>
                <span>{t.shortcuts.openHelp}</span>
              </li>
              <li>
                <kbd>Esc</kbd>
                <span>{t.shortcuts.closeHelp}</span>
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
