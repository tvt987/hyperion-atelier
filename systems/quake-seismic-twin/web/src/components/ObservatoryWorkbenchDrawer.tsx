import React from 'react';
import type {
  BuildingIsolationResult,
  EarlyWarningResult,
  QuakeMLExportResult,
  RuptureResult,
  ScenarioPreset,
  SeismicScenarioInput,
} from '../engine/seismicPhysics';
import type { DrawerPanelId, Translations } from '../i18n/translations';
import { BaseIsolationTab } from './BaseIsolationTab';
import { HistoricalComparePanel } from './HistoricalComparePanel';
import { QuakeMLExportTab } from './QuakeMLExportTab';
import { SeismogramEewTab } from './SeismogramEewTab';

export interface ObservatoryWorkbenchDrawerProps {
  activePanel: DrawerPanelId;
  activePresetId: ScenarioPreset['id'];
  input: SeismicScenarioInput;
  rupture: RuptureResult;
  eew: EarlyWarningResult;
  isolation: BuildingIsolationResult;
  exportBundle: QuakeMLExportResult;
  ruptureClockS: number;
  onSelectPanel: (panel: DrawerPanelId) => void;
  onClose: () => void;
  onUpdateInput: (patch: Partial<SeismicScenarioInput>) => void;
  onSelectPreset: (preset: ScenarioPreset) => void;
  t: Translations;
}

const PANELS: readonly DrawerPanelId[] = ['eew', 'lrb', 'compare', 'export'];

export const ObservatoryWorkbenchDrawer: React.FC<ObservatoryWorkbenchDrawerProps> = ({
  activePanel,
  activePresetId,
  input,
  rupture,
  eew,
  isolation,
  exportBundle,
  ruptureClockS,
  onSelectPanel,
  onClose,
  onUpdateInput,
  onSelectPreset,
  t,
}) => {
  return (
    <aside className="obs-right-drawer" aria-label="Observatory Analytical Workbench">
      <div className="obs-drawer-bar">
        <div className="obs-drawer-tabs" role="tablist">
          {PANELS.map((panel) => (
            <button
              key={panel}
              type="button"
              role="tab"
              aria-selected={activePanel === panel}
              data-testid={`drawer-tab-${panel}`}
              className={`obs-drawer-tab ${activePanel === panel ? 'active' : ''}`}
              onClick={() => onSelectPanel(panel)}
            >
              {t.drawerTabs[panel]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="obs-drawer-close"
          onClick={onClose}
          aria-label={t.closeDrawerBtn}
        >
          {t.closeDrawerBtn}
        </button>
      </div>

      <div className="obs-drawer-body">
        {activePanel === 'eew' && (
          <SeismogramEewTab
            input={input}
            rupture={rupture}
            eew={eew}
            ruptureClockS={ruptureClockS}
            onUpdateInput={onUpdateInput}
            t={t}
          />
        )}
        {activePanel === 'lrb' && (
          <BaseIsolationTab
            input={input}
            rupture={rupture}
            isolation={isolation}
            onUpdateInput={onUpdateInput}
            t={t}
          />
        )}
        {activePanel === 'compare' && (
          <HistoricalComparePanel
            activePresetId={activePresetId}
            onSelectPreset={onSelectPreset}
            t={t}
          />
        )}
        {activePanel === 'export' && (
          <QuakeMLExportTab
            input={input}
            exportBundle={exportBundle}
            rupture={rupture}
            eew={eew}
            isolation={isolation}
            t={t}
          />
        )}
      </div>
    </aside>
  );
};

export default ObservatoryWorkbenchDrawer;
