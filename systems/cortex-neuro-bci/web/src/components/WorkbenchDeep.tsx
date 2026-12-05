import React from "react";
import type {
  AnalyzeEegResult,
  ButterworthResult,
  KalmanCursorResult,
  MentalState,
  MotorImageryResult,
  NotchFreq,
  P300SpellerResult,
  SpikeSortingResult,
} from "../engine/neuroDsp";
import type { Translations } from "../i18n/translations";
import CalibrationExportTab from "./CalibrationExportTab";
import KalmanSpikeLab from "./KalmanSpikeLab";
import MotorP300Tab from "./MotorP300Tab";
import SpectralChannelsTab from "./SpectralChannelsTab";

export type WorkbenchModuleId = "spectral" | "kalman" | "decoders" | "calibration";

interface WorkbenchDeepProps {
  activeModule: WorkbenchModuleId;
  onChangeModule: (mod: WorkbenchModuleId) => void;
  eeg: AnalyzeEegResult;
  selectedChannel: string;
  onSelectChannel: (name: string) => void;
  enableFilters: boolean;
  onToggleFilters: () => void;
  notchHz: NotchFreq;
  bandpassHighHz: number;
  mentalState: MentalState;
  seed: number;
  miResult: MotorImageryResult;
  intendedClass: "left_hand" | "right_hand" | "rest";
  onChangeIntendedClass: (cls: "left_hand" | "right_hand" | "rest") => void;
  trialDurationSec: number;
  onChangeTrialDuration: (sec: number) => void;
  p300Result: P300SpellerResult;
  targetSymbol: string;
  onChangeTargetSymbol: (sym: string) => void;
  flashRepetitions: number;
  onChangeFlashReps: (k: number) => void;
  stimulusSoaMs: number;
  onChangeSoaMs: (ms: number) => void;
  kalmanResult: KalmanCursorResult;
  targetAngleDeg: number;
  onChangeTargetAngle: (deg: number) => void;
  spikeResult: SpikeSortingResult;
  butterworthResult: ButterworthResult;
  t: Translations;
}

const WorkbenchDeep: React.FC<WorkbenchDeepProps> = ({
  activeModule,
  onChangeModule,
  eeg,
  selectedChannel,
  onSelectChannel,
  enableFilters,
  onToggleFilters,
  notchHz,
  bandpassHighHz,
  mentalState,
  seed,
  miResult,
  intendedClass,
  onChangeIntendedClass,
  trialDurationSec,
  onChangeTrialDuration,
  p300Result,
  targetSymbol,
  onChangeTargetSymbol,
  flashRepetitions,
  onChangeFlashReps,
  stimulusSoaMs,
  onChangeSoaMs,
  kalmanResult,
  targetAngleDeg,
  onChangeTargetAngle,
  spikeResult,
  butterworthResult,
  t,
}) => {
  const modules: Array<[WorkbenchModuleId, string]> = [
    ["spectral", t.workbenchTabs.spectral],
    ["kalman", t.workbenchTabs.kalman],
    ["decoders", t.workbenchTabs.decoders],
    ["calibration", t.workbenchTabs.calibration],
  ];

  return (
    <section
      id="clinical-workbench"
      className="workbench-deep-section"
      aria-label="Clinical Neuro-DSP Deep Workbench"
    >
      <div className="workbench-nav-bar" role="tablist" aria-label="Deep Clinical Workbench Modules">
        {modules.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeModule === id}
            className={`workbench-tab-btn ${activeModule === id ? "active" : ""}`}
            onClick={() => onChangeModule(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {activeModule === "spectral" && (
        <SpectralChannelsTab
          eeg={eeg}
          selectedChannel={selectedChannel}
          onSelectChannel={onSelectChannel}
          enableFilters={enableFilters}
          onToggleFilters={onToggleFilters}
          t={t}
        />
      )}

      {activeModule === "kalman" && (
        <KalmanSpikeLab
          kalman={kalmanResult}
          targetAngleDeg={targetAngleDeg}
          onChangeTargetAngle={onChangeTargetAngle}
          spikes={spikeResult}
          butterworth={butterworthResult}
          t={t}
        />
      )}

      {activeModule === "decoders" && (
        <MotorP300Tab
          miResult={miResult}
          intendedClass={intendedClass}
          onChangeIntendedClass={onChangeIntendedClass}
          trialDurationSec={trialDurationSec}
          onChangeTrialDuration={onChangeTrialDuration}
          p300Result={p300Result}
          targetSymbol={targetSymbol}
          onChangeTargetSymbol={onChangeTargetSymbol}
          flashRepetitions={flashRepetitions}
          onChangeFlashReps={onChangeFlashReps}
          stimulusSoaMs={stimulusSoaMs}
          onChangeSoaMs={onChangeSoaMs}
          t={t}
        />
      )}

      {activeModule === "calibration" && (
        <CalibrationExportTab
          eeg={eeg}
          selectedChannel={selectedChannel}
          onSelectChannel={onSelectChannel}
          notchHz={notchHz}
          bandpassHighHz={bandpassHighHz}
          mentalState={mentalState}
          seed={seed}
          t={t}
        />
      )}
    </section>
  );
};

export default WorkbenchDeep;
