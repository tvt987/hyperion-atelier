import type {
  BrakingCurveResponse,
  CorridorCapacityResponse,
  CorridorSimulationConfig,
  DrawerTabId,
  InjectedIncident,
  RailMlExportResponse,
  TimetableRecoveryResponse,
} from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';
import BrakingCurvePanel from './BrakingCurvePanel';
import RegenGridPanel from './RegenGridPanel';
import TimetableExportPanel from './TimetableExportPanel';

interface WorkbenchDrawerProps {
  readonly activeTab: DrawerTabId;
  readonly onSelectTab: (tab: DrawerTabId) => void;
  readonly onClose: () => void;
  readonly config: CorridorSimulationConfig;
  readonly braking: BrakingCurveResponse;
  readonly capacity: CorridorCapacityResponse;
  readonly timetable: TimetableRecoveryResponse;
  readonly railMl: RailMlExportResponse;
  readonly activeIncident: InjectedIncident | null;
  readonly onSelectTrain: (trainId: string) => void;
  readonly t: TranslationDictionary;
}

const DRAWER_TABS: readonly DrawerTabId[] = ['braking', 'regen', 'timetable', 'export'];

export default function WorkbenchDrawer({
  activeTab,
  onSelectTab,
  onClose,
  config,
  braking,
  capacity,
  timetable,
  railMl,
  activeIncident,
  onSelectTrain,
  t,
}: WorkbenchDrawerProps) {
  return (
    <aside className="right-workbench-drawer" aria-label="UNISIG ETCS Engineering Lab" data-testid="right-lab-drawer">
      <div className="drawer-tab-bar" role="tablist">
        {DRAWER_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className={`drawer-tab-btn ${activeTab === tab ? 'active' : ''}`}
            onClick={() => onSelectTab(tab)}
            data-testid={`drawer-tab-${tab}`}
          >
            {t.drawerTabs[tab]}
          </button>
        ))}
        <button
          type="button"
          className="drawer-close-btn"
          onClick={onClose}
          aria-label={t.controls.closeLab}
          title={t.controls.closeLab}
        >
          X
        </button>
      </div>

      <div className="drawer-scroll-body">
        {activeTab === 'braking' && <BrakingCurvePanel braking={braking} t={t} />}
        {activeTab === 'regen' && (
          <RegenGridPanel config={config} capacity={capacity} onSelectTrain={onSelectTrain} t={t} />
        )}
        {activeTab === 'timetable' && (
          <TimetableExportPanel
            mode="timetable"
            timetable={timetable}
            railMl={railMl}
            braking={braking}
            capacity={capacity}
            activeIncident={activeIncident}
            t={t}
          />
        )}
        {activeTab === 'export' && (
          <TimetableExportPanel
            mode="export"
            timetable={timetable}
            railMl={railMl}
            braking={braking}
            capacity={capacity}
            activeIncident={activeIncident}
            t={t}
          />
        )}
      </div>

      {/* Branded A4 SBB Dispatch Audit Sheet (visible strictly in @media print) */}
      <section className="print-a4-audit" aria-hidden="true">
        <div className="print-header">
          <strong>{t.exportLab.auditBanner}</strong>
          <span>RBC-SBB-GOT-01 · {railMl.specification}</span>
        </div>
        <div className="print-grid tabular">
          <div>EMU: {braking.trainName}</div>
          <div>ETCS: {config.etcsLevel} | mu={braking.adhesionFactor.toFixed(2)}</div>
          <div>Service Brake: {braking.serviceBrakingDistanceM.toFixed(1)} m</div>
          <div>EBI Dist: {braking.emergencyBrakingDistanceM.toFixed(1)} m</div>
          <div>Throughput: {capacity.l3TrainsPerHour.toFixed(2)} tr/h (+{capacity.throughputBoostPercent.toFixed(2)}%)</div>
          <div>25 kV Bus: {capacity.regenerativeBraking.catenaryVoltageKv.toFixed(2)} kV ({capacity.regenerativeBraking.dailyCorridorRecoveryMwh.toFixed(2)} MWh/d)</div>
          <div>SHA-256: {railMl.checksumSha256}</div>
        </div>
      </section>
    </aside>
  );
}
