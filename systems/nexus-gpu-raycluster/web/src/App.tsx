import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  exportNcclManifest,
  simulateAllReduce,
  simulateParallelismMfu,
  simulateStragglerEttr,
  type AllReduceRequest,
  type ParallelismMfuRequest,
  type StragglerEttrRequest,
} from "./engine/fabricEngine";
import { TRANSLATIONS, type Lang } from "./i18n/translations";
import type { CameraPreset, CollectiveVisualMode } from "./components/SuperPodFabric3D";

const SuperPodFabric3D = lazy(() => import("./components/SuperPodFabric3D"));
const AllReduceLabTab = lazy(() => import("./components/AllReduceLabTab"));
const ParallelismEttrTab = lazy(() => import("./components/ParallelismEttrTab"));
const NcclExportTab = lazy(() => import("./components/NcclExportTab"));

type TabId = "superpod" | "allreduce" | "parallelism" | "export";
const TAB_ORDER: readonly TabId[] = ["superpod", "allreduce", "parallelism", "export"];

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const [activeTab, setActiveTab] = useState<TabId>("superpod");
  const [showShortcuts, setShowShortcuts] = useState(false);

  // 3D Viewport controls
  const [isPlaying, setIsPlaying] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("SUPERPOD");
  const [resetSignal, setResetSignal] = useState(0);
  const [collectiveMode, setCollectiveMode] = useState<CollectiveVisualMode>("AUTO");

  // Shared Fabric Simulation State
  const [allReduceReq, setAllReduceReq] = useState<AllReduceRequest>({
    gpuCount: 512,
    messageSizeMb: 256,
    interconnect: "IB_XDR_800",
    nvlinkDomain: "NVLINK5_NVL72",
    railOptimized: true,
    ecnCongestionRatio: 0.05,
  });

  const [parReq, setParReq] = useState<ParallelismMfuRequest>({
    modelParamsBillions: 405,
    tensorParallel: 8,
    pipelineParallel: 8,
    dataParallel: 8,
    microBatchCount: 64,
    seqLength: 8192,
    globalBatchTokensM: 16,
    interconnect: "IB_XDR_800",
    nvlinkDomain: "NVLINK5_NVL72",
    railOptimized: true,
    fp8Enabled: false,
    overlapCommEnabled: true,
  });

  const [ettrReq, setEttrReq] = useState<StragglerEttrRequest>({
    gpuCount: 1024,
    baseStepTimeMs: 850,
    stragglerSeverityPct: 45,
    opticalFlapRatePerHour: 0.4,
    mtbfHoursPerGpu: 4500,
    checkpointIntervalMin: 30,
    checkpointMode: "ASYNC_IN_MEMORY",
    autoFailoverEnabled: false,
  });

  const [clusterName, setClusterName] = useState("nexus-nvl72-superpod");

  const t = TRANSLATIONS[lang];

  const allReduceRes = useMemo(() => simulateAllReduce(allReduceReq), [allReduceReq]);
  const parRes = useMemo(
    () =>
      simulateParallelismMfu({
        ...parReq,
        interconnect: allReduceReq.interconnect,
        nvlinkDomain: allReduceReq.nvlinkDomain,
        railOptimized: allReduceReq.railOptimized,
      }),
    [parReq, allReduceReq.interconnect, allReduceReq.nvlinkDomain, allReduceReq.railOptimized]
  );
  const ettrRes = useMemo(() => simulateStragglerEttr(ettrReq), [ettrReq]);
  const manifestRes = useMemo(
    () =>
      exportNcclManifest({
        clusterName,
        gpuCount: allReduceReq.gpuCount,
        tensorParallel: parReq.tensorParallel,
        pipelineParallel: parReq.pipelineParallel,
        dataParallel: parReq.dataParallel,
        interconnect: allReduceReq.interconnect,
        nvlinkDomain: allReduceReq.nvlinkDomain,
        railOptimized: allReduceReq.railOptimized,
        checkpointMode: ettrReq.checkpointMode,
        autoFailoverEnabled: ettrReq.autoFailoverEnabled,
        messageSizeMb: allReduceReq.messageSizeMb,
      }),
    [clusterName, allReduceReq, parReq, ettrReq]
  );

  const patchAllReduce = useCallback((patch: Partial<AllReduceRequest>) => {
    setAllReduceReq((prev) => ({ ...prev, ...patch }));
  }, []);

  const patchPar = useCallback((patch: Partial<ParallelismMfuRequest>) => {
    setParReq((prev) => ({ ...prev, ...patch }));
  }, []);

  const patchEttr = useCallback((patch: Partial<StragglerEttrRequest>) => {
    setEttrReq((prev) => ({ ...prev, ...patch }));
  }, []);

  // VIP Pro Studio Keyboard Shortcuts (1-4, Space, R, L, ?, Esc) — editable-input guarded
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

      if (e.key === "Escape") {
        setShowShortcuts(false);
        return;
      }

      if (e.key === "?") {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
        return;
      }

      if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        const idx = Number(e.key) - 1;
        setActiveTab(TAB_ORDER[idx]);
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === "r" || e.key === "r") {
        setCameraPreset("SUPERPOD");
        setResetSignal((n) => n + 1);
        return;
      }

      if (lower === "l" || e.key === "l") {
        setLang((prev) => (prev === "en" ? "vi" : "en"));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="nexus-shell">
      <header className="nexus-header">
        <div className="brand-group">
          <div className="brand-emblem" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="6" height="18" rx="1.5" fill="#F59E0B" />
              <rect x="15" y="3" width="6" height="18" rx="1.5" fill="#06B6D4" />
              <path d="M9 8H15M9 16H15" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </div>
          <div className="brand-copy">
            <div className="brand-title-row">
              <h1 className="brand-title">{t.brandTitle}</h1>
              <span className="version-pill">{t.versionTag}</span>
            </div>
            <p className="brand-subtitle">{t.brandSubtitle}</p>
          </div>
        </div>

        <div className="header-actions">
          <span
            className={`status-badge ${ettrReq.autoFailoverEnabled ? "protected" : "alert"}`}
          >
            <span className="status-dot" />
            {ettrReq.autoFailoverEnabled ? t.header.failoverProtected : t.header.stragglerAlert}
          </span>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setLang((prev) => (prev === "en" ? "vi" : "en"))}
          >
            {t.header.langToggle}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setShowShortcuts((prev) => !prev)}
          >
            {t.header.shortcutsBtn}
          </button>
        </div>
      </header>

      <nav className="tab-rail" role="tablist" aria-label="Workspace navigation">
        {TAB_ORDER.map((tabId) => (
          <button
            key={tabId}
            type="button"
            role="tab"
            aria-selected={activeTab === tabId}
            className={`tab-btn ${activeTab === tabId ? "active" : ""}`}
            onClick={() => setActiveTab(tabId)}
          >
            {t.tabs[tabId]}
          </button>
        ))}
      </nav>

      <main>
        <Suspense fallback={<div className="tab-loader">Loading NVL72 SuperPOD Module...</div>}>
          {activeTab === "superpod" && (
            <SuperPodFabric3D
              t={t}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              cameraPreset={cameraPreset}
              onSelectPreset={(preset) => {
                setCameraPreset(preset);
                setResetSignal((n) => n + 1);
              }}
              resetSignal={resetSignal}
              collectiveMode={collectiveMode}
              onCollectiveModeChange={setCollectiveMode}
              interconnect={allReduceReq.interconnect}
              onInterconnectChange={(ic) => patchAllReduce({ interconnect: ic })}
              autoFailoverEnabled={ettrReq.autoFailoverEnabled}
              onToggleAutoFailover={() =>
                patchEttr({ autoFailoverEnabled: !ettrReq.autoFailoverEnabled })
              }
              stragglerSeverityPct={ettrReq.stragglerSeverityPct}
              onStragglerSeverityChange={(val) => patchEttr({ stragglerSeverityPct: val })}
              allReduce={allReduceRes}
              parallelism={parRes}
              ettr={ettrRes}
            />
          )}

          {activeTab === "allreduce" && (
            <AllReduceLabTab
              t={t}
              req={allReduceReq}
              result={allReduceRes}
              onChange={patchAllReduce}
            />
          )}

          {activeTab === "parallelism" && (
            <ParallelismEttrTab
              t={t}
              parReq={parReq}
              parRes={parRes}
              onParChange={patchPar}
              ettrReq={ettrReq}
              ettrRes={ettrRes}
              onEttrChange={patchEttr}
            />
          )}

          {activeTab === "export" && (
            <NcclExportTab
              t={t}
              clusterName={clusterName}
              onClusterNameChange={setClusterName}
              nvlinkDomain={allReduceReq.nvlinkDomain}
              checkpointMode={ettrReq.checkpointMode}
              manifest={manifestRes}
            />
          )}
        </Suspense>
      </main>

      <footer className="nexus-footer">
        <span>{t.footer.left}</span>
        <span>{t.footer.right}</span>
      </footer>

      {showShortcuts && (
        <div
          className="shortcut-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t.shortcuts.title}
          onClick={() => setShowShortcuts(false)}
        >
          <div className="shortcut-modal" onClick={(e) => e.stopPropagation()}>
            <div className="compare-head">
              <h2 className="panel-title">{t.shortcuts.title}</h2>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowShortcuts(false)}
              >
                {t.shortcuts.close}
              </button>
            </div>
            <div className="shortcut-list">
              <div className="shortcut-row">
                <span>{t.shortcuts.tabsDesc}</span>
                <span className="kbd-chip">1 - 4</span>
              </div>
              <div className="shortcut-row">
                <span>{t.shortcuts.spaceDesc}</span>
                <span className="kbd-chip">Space</span>
              </div>
              <div className="shortcut-row">
                <span>{t.shortcuts.resetDesc}</span>
                <span className="kbd-chip">R</span>
              </div>
              <div className="shortcut-row">
                <span>{t.shortcuts.langDesc}</span>
                <span className="kbd-chip">L</span>
              </div>
              <div className="shortcut-row">
                <span>{t.shortcuts.legendDesc}</span>
                <span className="kbd-chip">?</span>
              </div>
              <div className="shortcut-row">
                <span>{t.shortcuts.escDesc}</span>
                <span className="kbd-chip">Esc</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
