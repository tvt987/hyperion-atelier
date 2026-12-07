import {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { simulateBreach } from "./engine/breachGraphTwin";
import { ENTERPRISE_NODES, findTopologyNode } from "./engine/presets";
import { evaluateSvidRotation } from "./engine/spiffeAuthTwin";
import type {
  ArchitectureMode,
  AuthMethodId,
  CameraPreset,
  IdentityNode,
  LightingAtmosphere,
  RelationTuple,
} from "./engine/types";
import type { WorkbenchSection } from "./components/WorkbenchDeep";
import { TRANSLATIONS, type Locale } from "./i18n/translations";

const CitadelStage3D = lazy(() => import("./components/CitadelStage3D"));
const WorkbenchDeep = lazy(() => import("./components/WorkbenchDeep"));
const loadProjectDocsDrawer = () => import("./components/ProjectDocsDrawer");
const ProjectDocsDrawer = lazy(loadProjectDocsDrawer);

const EDGE_IDENTITIES = ENTERPRISE_NODES.filter((n) => n.ring === 0);

function formatCompactUsd(amount: number): string {
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `$${Math.round(amount / 1_000)}K`;
  return `$${amount.toFixed(0)}`;
}

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [breachActive, setBreachActive] = useState<boolean>(true);
  const [compromisedId, setCompromisedId] = useState<string>("user:dave");
  const [selectedNodeId, setSelectedNodeId] = useState<string>("user:dave");
  const [architectureMode, setArchitectureMode] = useState<ArchitectureMode>(
    "zero-trust-spiffe-rebac",
  );
  const [authMethod, setAuthMethod] = useState<AuthMethodId>("sms-otp");
  const [svidTtlMinutes, setSvidTtlMinutes] = useState<number>(15);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("graph");
  const [cameraResetNonce, setCameraResetNonce] = useState<number>(0);
  const [lightingMode, setLightingMode] = useState<LightingAtmosphere>("daylight");
  const [cutawayEnabled, setCutawayEnabled] = useState<boolean>(false);
  const [customTuples, setCustomTuples] = useState<RelationTuple[]>([]);
  const [workbenchSection, setWorkbenchSection] = useState<WorkbenchSection>("rebac");
  const [workbenchMounted, setWorkbenchMounted] = useState<boolean>(false);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [tourToggleNonce, setTourToggleNonce] = useState<number>(0);
  const [soundToggleNonce, setSoundToggleNonce] = useState<number>(0);

  const t = TRANSLATIONS[locale];

  // Wave 19E: Defer heavy graph/SVID recomputations so controls stay <16ms INP
  const deferredCompromisedId = useDeferredValue(compromisedId);
  const deferredArchitectureMode = useDeferredValue(architectureMode);
  const deferredAuthMethod = useDeferredValue(authMethod);
  const deferredSvidTtlMinutes = useDeferredValue(svidTtlMinutes);
  const deferredCustomTuples = useDeferredValue(customTuples);

  // Rule 5: Defer workbench-deep chunk strictly until after initial hero paint (<= 4 T=0 chunks)
  useEffect(() => {
    let timerId = 0;
    const rafId = requestAnimationFrame(() => {
      timerId = window.setTimeout(() => {
        startTransition(() => setWorkbenchMounted(true));
      }, 220);
    });
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, []);

  // Immediately suspend background WebGL2 while docs reader is open (0% GPU burn, zero race)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: docsOpen } }));
  }, [docsOpen]);

  const simulation = useMemo(
    () =>
      simulateBreach({
        compromisedIdentityId: deferredCompromisedId,
        architectureMode: deferredArchitectureMode,
        authMethod: deferredAuthMethod,
        svidTtlMinutes: deferredSvidTtlMinutes,
        requireMtls: deferredArchitectureMode !== "flat-vpn",
        enforceRebac: deferredArchitectureMode === "zero-trust-spiffe-rebac",
        enforcePasskeyStepUp: deferredArchitectureMode === "zero-trust-spiffe-rebac",
        customTuples: deferredCustomTuples,
      }),
    [
      deferredCompromisedId,
      deferredArchitectureMode,
      deferredAuthMethod,
      deferredSvidTtlMinutes,
      deferredCustomTuples,
    ],
  );

  const svidRotation = useMemo(
    () =>
      evaluateSvidRotation({
        activeSvidTtlMinutes: deferredSvidTtlMinutes,
        staticKeyTtlDays: 90,
        attackerMedianPivotMinutes: 45,
      }),
    [deferredSvidTtlMinutes],
  );

  const selectedNode = useMemo(
    () => findTopologyNode(selectedNodeId) ?? ENTERPRISE_NODES[0],
    [selectedNodeId],
  );

  const handleResetCamera = useCallback(() => {
    setCameraPreset("graph");
    setCameraResetNonce((n) => n + 1);
  }, []);

  const handleAddTuple = useCallback((tuple: RelationTuple) => {
    startTransition(() => {
      setCustomTuples((prev) => [...prev, tuple]);
    });
  }, []);

  const handleResetTuples = useCallback(() => {
    startTransition(() => {
      setCustomTuples([]);
    });
  }, []);

  const handleNodeClick = useCallback((node: IdentityNode) => {
    setSelectedNodeId(node.id);
    if (node.ring === 0) {
      startTransition(() => {
        setCompromisedId(node.id);
        setBreachActive(true);
      });
    }
  }, []);

  const handleJumpToWorkbench = useCallback((section: WorkbenchSection) => {
    startTransition(() => {
      setWorkbenchMounted(true);
      setWorkbenchSection(section);
    });
    window.setTimeout(() => {
      const target = document.getElementById("deep-workbench");
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 60);
  }, []);

  // Input-guarded studio keyboard shortcuts (1-4, Space, C, D, R, T, M, L, ?, Esc)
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
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (docsOpen) {
        if (e.key === "Escape") {
          setDocsOpen(false);
        }
        return;
      }

      if (e.key === "1") setCameraPreset("graph");
      else if (e.key === "2") setCameraPreset("breach-ring");
      else if (e.key === "3") setCameraPreset("crown-vault");
      else if (e.key === "4") setCameraPreset("top-down");
      else if (e.code === "Space") {
        e.preventDefault();
        setBreachActive((prev) => !prev);
      } else if (e.key === "c" || e.key === "C") {
        setCutawayEnabled((prev) => !prev);
      } else if (e.key === "d" || e.key === "D") {
        setLightingMode((prev) => (prev === "daylight" ? "audit-dusk" : "daylight"));
      } else if (e.key === "r" || e.key === "R") {
        handleResetCamera();
      } else if (e.key === "t" || e.key === "T") {
        setTourToggleNonce((n) => n + 1);
      } else if (e.key === "m" || e.key === "M") {
        setSoundToggleNonce((n) => n + 1);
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
  }, [docsOpen, handleResetCamera]);

  const selectedIsCompromised =
    breachActive &&
    (selectedNode.id === simulation.compromisedIdentityId ||
      simulation.activeMetrics.compromisedNodes.some((n) => n.nodeId === selectedNode.id));

  return (
    <div className="aegis-shell">
      {/* Slim Swiss Alabaster & Brushed Brass Studio Masthead (<= 52px) */}
      <header className="studio-masthead">
        <div className="masthead-brand">
          <div className="vault-emblem" aria-hidden="true">
            <svg viewBox="0 0 36 36" width="24" height="24">
              <path
                d="M18 3 L31 8.5 V18 C31 25.5 25.4 31 18 33 C10.6 31 5 25.5 5 18 V8.5 Z"
                fill="#1E3A8A"
              />
              <path
                d="M18 8.5 L25.5 11.8 V17.8 C25.5 22.5 22.2 26.2 18 27.6 C13.8 26.2 10.5 22.5 10.5 17.8 V11.8 Z"
                fill="none"
                stroke="#D4B26F"
                strokeWidth="1.8"
              />
              <circle cx="18" cy="17.5" r="3.4" fill="#047857" stroke="#FFFFFF" strokeWidth="1.4" />
            </svg>
          </div>
          <div className="brand-inline">
            <h1>{t.brandTitle}</h1>
            <span className="vault-tag">{t.vaultBadge}</span>
            <span className="twin-tag">{t.twinModeBadge}</span>
          </div>
        </div>

        {/* Camera & Atmosphere Studio Controls */}
        <div className="masthead-controls">
          <div className="preset-pill-bar" role="group" aria-label="3D camera views">
            <button
              type="button"
              className={`pill-btn ${cameraPreset === "graph" ? "active" : ""}`}
              onClick={() => setCameraPreset("graph")}
            >
              {t.scene.cameraGraph}
            </button>
            <button
              type="button"
              className={`pill-btn ${cameraPreset === "breach-ring" ? "active" : ""}`}
              onClick={() => setCameraPreset("breach-ring")}
            >
              {t.scene.cameraBreachRing}
            </button>
            <button
              type="button"
              className={`pill-btn ${cameraPreset === "crown-vault" ? "active" : ""}`}
              onClick={() => setCameraPreset("crown-vault")}
            >
              {t.scene.cameraCrownVault}
            </button>
            <button
              type="button"
              className={`pill-btn ${cameraPreset === "top-down" ? "active" : ""}`}
              onClick={() => setCameraPreset("top-down")}
            >
              {t.scene.cameraTopDown}
            </button>
          </div>

          <button
            type="button"
            className={`atmos-btn ${lightingMode === "audit-dusk" ? "active" : ""}`}
            onClick={() =>
              setLightingMode((prev) => (prev === "daylight" ? "audit-dusk" : "daylight"))
            }
          >
            {lightingMode === "daylight" ? t.scene.lightDusk : t.scene.lightDaylight}
          </button>

          <button
            type="button"
            className="workbench-jump-btn"
            onClick={() => handleJumpToWorkbench("precedence")}
          >
            {t.scene.inspectInWorkbench}
          </button>

          <button
            type="button"
            className={`docs-launcher-btn ${docsOpen ? "active" : ""}`}
            data-testid="project-docs-launcher"
            onPointerEnter={() => void loadProjectDocsDrawer()}
            onFocus={() => void loadProjectDocsDrawer()}
            onClick={() => setDocsOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={docsOpen}
          >
            <svg viewBox="0 0 18 18" width="13" height="13" aria-hidden="true">
              <path
                d="M3.5 3.5h7.2L14.5 7.3v7.2a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M10.5 3.5v4h4M6 10.2h6M6 12.8h4.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>{t.scene.docsLauncher}</span>
          </button>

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

      {/* Primary Above-the-Fold 3D Citadel Rotunda + Right Tactical Containment Rail */}
      <main className="hero-stage-grid">
        <Suspense
          fallback={
            <div className="citadel-stage-card loading-stage">
              Initializing Swiss Alabaster Zero-Trust Identity Citadel...
            </div>
          }
        >
          <CitadelStage3D
            breachActive={breachActive}
            simulation={simulation}
            cameraPreset={cameraPreset}
            cameraResetNonce={cameraResetNonce}
            lightingMode={lightingMode}
            cutawayEnabled={cutawayEnabled}
            selectedNodeId={selectedNodeId}
            svidTtlMinutes={svidTtlMinutes}
            docsOpen={docsOpen}
            tourToggleNonce={tourToggleNonce}
            soundToggleNonce={soundToggleNonce}
            onCameraPresetChange={setCameraPreset}
            onNodeClick={handleNodeClick}
            onToggleCutaway={() => {
              setCutawayEnabled((prev) => {
                const nextVal = !prev;
                setCameraPreset(nextVal ? "crown-vault" : "graph");
                return nextVal;
              });
            }}
            t={t}
          />
        </Suspense>

        <aside className="vault-card control-rail" aria-label="Containment controls">
          <button
            type="button"
            className={`breach-cta-btn ${breachActive ? "cta-restore" : "cta-inject"}`}
            onClick={() => startTransition(() => setBreachActive((prev) => !prev))}
          >
            {breachActive ? t.scene.clearBreach : t.scene.injectStolenCred}
          </button>

          {/* 1-Click Architecture Comparison Switch (collapses blast radius -90.9%) */}
          <div className="arch-segment-group" role="group" aria-label={t.scene.architectureMode}>
            <button
              type="button"
              className={`arch-seg-btn ${
                architectureMode === "zero-trust-spiffe-rebac" ? "active" : ""
              }`}
              onClick={() => startTransition(() => setArchitectureMode("zero-trust-spiffe-rebac"))}
            >
              {t.scene.modeZeroTrustShort}
            </button>
            <button
              type="button"
              className={`arch-seg-btn ${architectureMode === "partial-rbac" ? "active" : ""}`}
              onClick={() => startTransition(() => setArchitectureMode("partial-rbac"))}
            >
              {t.scene.modePartialShort}
            </button>
            <button
              type="button"
              className={`arch-seg-btn ${
                architectureMode === "flat-vpn" ? "active-danger" : ""
              }`}
              onClick={() => startTransition(() => setArchitectureMode("flat-vpn"))}
            >
              {t.scene.modeFlatShort}
            </button>
          </div>

          <div className="control-fields">
            <label className="field-block">
              <span>{t.scene.compromisedIdentity}</span>
              <select
                value={compromisedId}
                onChange={(e) => {
                  const val = e.target.value;
                  startTransition(() => {
                    setCompromisedId(val);
                    setSelectedNodeId(val);
                  });
                }}
              >
                {EDGE_IDENTITIES.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.id} - {node.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="control-row-2">
              <label className="field-block">
                <span>{t.scene.authFactor}</span>
                <select
                  value={authMethod}
                  onChange={(e) => {
                    const val = e.target.value as AuthMethodId;
                    startTransition(() => setAuthMethod(val));
                  }}
                >
                  <option value="sms-otp">SMS OTP (18.5)</option>
                  <option value="totp">App TOTP (46.0)</option>
                  <option value="platform-passkey">Passkey (97.2)</option>
                  <option value="fido2-hardware-passkey">FIDO2 HW (99.4)</option>
                  <option value="spiffe-svid">SPIFFE (99.7)</option>
                </select>
              </label>

              <label className="field-block">
                <span>{t.scene.svidRotationTtl}</span>
                <select
                  value={svidTtlMinutes}
                  onChange={(e) => {
                    const ttl = Number(e.target.value);
                    startTransition(() => setSvidTtlMinutes(ttl));
                  }}
                >
                  <option value={15}>15m SPIFFE</option>
                  <option value={60}>60m OIDC</option>
                  <option value={1440}>24h IAM</option>
                  <option value={129600}>90d Static</option>
                </select>
              </label>
            </div>
          </div>

          {/* Direct 3D Selected Monolith Inspector */}
          <div className="selected-node-card">
            <div className="selected-node-head">
              <span className="selected-node-kicker">{t.scene.selectedNodeTitle}</span>
              <span
                className={`mono-badge ${
                  selectedIsCompromised ? "badge-crimson" : "badge-emerald"
                }`}
              >
                {selectedIsCompromised ? "EXPOSED" : "CONTAINED"}
              </span>
            </div>
            <div className="selected-node-name">{selectedNode.label}</div>
            <div className="selected-node-uri mono-text">{selectedNode.spiffeId}</div>
            <div className="selected-node-stats mono-text">
              <span>Req: {selectedNode.requiredRelation}</span>
              <span>Avoided: {formatCompactUsd(simulation.avoidedLossUsd)}</span>
            </div>
          </div>

          {/* Live Containment Intercept Feed */}
          <div className="intercept-panel">
            <div className="intercept-head">
              <h3>{t.scene.blockedEventsTitle}</h3>
              <span className="mono-badge badge-emerald">
                {simulation.activeMetrics.blockedEdges.length} BLOCKED
              </span>
            </div>

            {simulation.activeMetrics.blockedEdges.length === 0 ? (
              <div className="alert-flat-vpn">{t.scene.noBlockedFlatVpn}</div>
            ) : (
              <ul className="intercept-list scroll-contain">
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
      </main>

      {/* Deferred Single-Chunk Deep Engineering Workbench (Below the Fold) */}
      {workbenchMounted && (
        <Suspense
          fallback={
            <div className="vault-card loading-workbench">
              Loading Zanzibar ReBAC, Policy Precedence &amp; SVID Chain Workbench...
            </div>
          }
        >
          <WorkbenchDeep
            activeSection={workbenchSection}
            onSectionChange={setWorkbenchSection}
            simulation={simulation}
            svidRotation={svidRotation}
            svidTtlMinutes={svidTtlMinutes}
            customTuples={customTuples}
            onAddTuple={handleAddTuple}
            onResetTuples={handleResetTuples}
            t={t}
          />
        </Suspense>
      )}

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
                <kbd>C</kbd>
                <span>{t.shortcuts.toggleCutaway}</span>
              </li>
              <li>
                <kbd>D</kbd>
                <span>{t.shortcuts.toggleLighting}</span>
              </li>
              <li>
                <kbd>R</kbd>
                <span>{t.shortcuts.resetCamera}</span>
              </li>
              <li>
                <kbd>T</kbd>
                <span>{t.shortcuts.toggleTour}</span>
              </li>
              <li>
                <kbd>M</kbd>
                <span>{t.shortcuts.toggleSound}</span>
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

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer open={docsOpen} onClose={() => setDocsOpen(false)} locale={locale} />
        </Suspense>
      )}
    </div>
  );
}
