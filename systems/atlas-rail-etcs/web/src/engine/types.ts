export type AdhesionMode = 'dry' | 'wet' | 'frost';
export type EtcsLevel = 'L2' | 'L3';
export type Locale = 'en' | 'vi';
export type CameraPreset = 'viaduct' | 'cab' | 'portal' | 'gorge';
export type DrawerTabId = 'braking' | 'regen' | 'timetable' | 'export';
export type TrackClickTool = 'inspect' | 'ebi' | 'frost' | 'tsr';
export type DiurnalPreset = 'noon' | 'dusk' | 'night';
export type ApiRuntimeMode = 'deterministic-twin' | 'live';

export interface InjectedIncident {
  readonly id: string;
  readonly kind: 'ebi' | 'frost' | 'tsr';
  readonly targetId: string;
  readonly targetLabel: string;
  readonly kmPosition: number;
  readonly speedLimitKmh?: number;
}

export interface SelectedSceneEntity {
  readonly id: string;
  readonly kind: 'train' | 'viaduct' | 'portal' | 'substation' | 'dispatch' | 'drone';
  readonly title: string;
  readonly subtitle: string;
  readonly badge: string;
  readonly trackLabel: string;
}

export interface RollingStockProfile {
  id: string;
  name: string;
  operator: string;
  massTonnes: number;
  lengthM: number;
  maxSpeedKmh: number;
  davisAKn: number;
  davisBKnPerMs: number;
  davisCKnPerMs2: number;
  maxPowerMw: number;
  regenEfficiency: number;
  rotatingMassFactor: number;
}

export interface StationNode {
  code: string;
  name: string;
  kilometer: number;
  elevationM: number;
  dwellMinutes: number;
}

export interface BrakingCurveRequest {
  trainId?: string;
  cruiseSpeedKmh?: number;
  targetSpeedKmh?: number;
  gradePermille?: number;
  adhesionMode?: AdhesionMode;
  serviceDecelMs2?: number;
  emergencyDecelMs2?: number;
  blockLengthM?: number;
  etcsLevel?: EtcsLevel;
}

export interface DavisResistanceBreakdown {
  rollingKn: number;
  mechanicalKn: number;
  aerodynamicKn: number;
  gradientKn: number;
  totalResistanceKn: number;
  tractionPowerMw: number;
  powerUtilizationPercent: number;
  gradientDecelAdjustMs2: number;
}

export interface BrakingCurvePoint {
  distanceToEoaM: number;
  permittedKmh: number;
  warningKmh: number;
  sbiKmh: number;
  ebiKmh: number;
  fixedBlockTargetKmh: number;
}

export interface BrakingCurveResponse {
  trainId: string;
  trainName: string;
  etcsLevel: EtcsLevel;
  adhesionMode: AdhesionMode;
  adhesionFactor: number;
  cruiseSpeedKmh: number;
  targetSpeedKmh: number;
  gradePermille: number;
  effectiveServiceDecelMs2: number;
  effectiveEmergencyDecelMs2: number;
  serviceBrakingDistanceM: number;
  emergencyBrakingDistanceM: number;
  l2FixedBlockSpacingM: number;
  l3MovingBlockSpacingM: number;
  spacingSavingsPercent: number;
  davisResistance: DavisResistanceBreakdown;
  curvePoints: BrakingCurvePoint[];
}

export interface CorridorCapacityRequest {
  trainId?: string;
  cruiseSpeedKmh?: number;
  gradePermille?: number;
  adhesionMode?: AdhesionMode;
  serviceDecelMs2?: number;
  blockLengthM?: number;
  dailyTrains?: number;
  stopsPerTrip?: number;
  corridorLengthKm?: number;
  gridReceptivity?: number;
}

export interface RegenEnergySummary {
  kineticEnergyPerStopKwh: number;
  dragLossPerStopKwh: number;
  potentialEnergyPerStopKwh: number;
  recoveredPerStopKwh: number;
  recoveryRatioPercent: number;
  peakRegenPowerMw: number;
  catenaryVoltageKv: number;
  tractionEnergyPerTripKwh: number;
  netEnergySavingsPercent: number;
  dailyCorridorRecoveryMwh: number;
  annualCorridorRecoveryGwh: number;
  co2AvoidedTonnesPerYear: number;
}

export interface SpeedHeadwayPoint {
  speedKmh: number;
  l2HeadwaySec: number;
  l3HeadwaySec: number;
  l2TrainsPerHour: number;
  l3TrainsPerHour: number;
  boostPercent: number;
}

export interface CorridorCapacityResponse {
  trainId: string;
  trainName: string;
  cruiseSpeedKmh: number;
  blockLengthM: number;
  l2HeadwaySec: number;
  l3HeadwaySec: number;
  l2TrainsPerHour: number;
  l3TrainsPerHour: number;
  throughputBoostPercent: number;
  extraTrainsPerHour: number;
  regenerativeBraking: RegenEnergySummary;
  speedSweep: SpeedHeadwayPoint[];
}

export interface TimetableRecoveryRequest {
  trainId?: string;
  cruiseSpeedKmh?: number;
  gradePermille?: number;
  serviceDecelMs2?: number;
  blockLengthM?: number;
  scheduledHeadwayMin?: number;
  disruptedTrainIndex?: number;
  disruptionStationIndex?: number;
  primaryDelayMin?: number;
}

export interface StationPassTiming {
  stationCode: string;
  stationName: string;
  kilometer: number;
  scheduledMin: number;
  level2Min: number;
  level3Min: number;
  delayL2Min: number;
  delayL3Min: number;
}

export interface TrainTimetableTrajectory {
  trainNumber: string;
  trainIndex: number;
  isPrimaryDisrupted: boolean;
  finalDelayL2Min: number;
  finalDelayL3Min: number;
  onTimeSlaL2: boolean;
  onTimeSlaL3: boolean;
  stations: StationPassTiming[];
}

export interface TimetableRecoveryResponse {
  trainId: string;
  corridorName: string;
  corridorLengthKm: number;
  primaryDelayMin: number;
  disruptedTrainNumber: string;
  disruptionStationCode: string;
  minHeadwayL2Min: number;
  minHeadwayL3Min: number;
  totalKnockOnDelayL2Min: number;
  totalKnockOnDelayL3Min: number;
  delayReductionPercent: number;
  punctualitySlaL2Percent: number;
  punctualitySlaL3Percent: number;
  recoveryStationCode: string;
  corridorStations: StationNode[];
  trains: TrainTimetableTrajectory[];
}

export interface RailMlExportRequest {
  trainId?: string;
  cruiseSpeedKmh?: number;
  gradePermille?: number;
  adhesionMode?: AdhesionMode;
  serviceDecelMs2?: number;
  emergencyDecelMs2?: number;
  blockLengthM?: number;
  etcsLevel?: EtcsLevel;
  primaryDelayMin?: number;
  disruptedTrainIndex?: number;
  disruptionStationIndex?: number;
  dailyTrains?: number;
  gridReceptivity?: number;
}

export interface MovementAuthorityPacket {
  trainNumber: string;
  nidEngine: number;
  etcsLevel: EtcsLevel;
  rbcId: string;
  qScale: number;
  positionKm: number;
  currentSpeedKmh: number;
  permittedSpeedKmh: number;
  ebiSpeedKmh: number;
  distanceToEoaM: number;
  dangerPointOverlapM: number;
  safeSeparationM: number;
  supervisionStatus: string;
  regenCatenaryKw: number;
}

export interface RailMlExportResponse {
  schema: string;
  specification: string;
  corridorId: string;
  corridorName: string;
  rbcCenterId: string;
  etcsLevel: EtcsLevel;
  trainId: string;
  trainName: string;
  checksumSha256: string;
  activeTrainCount: number;
  corridorThroughputTrainsPerHour: number;
  dailyRegenRecoveryMwh: number;
  delayReductionPercent: number;
  movementAuthorities: MovementAuthorityPacket[];
  recoveredTimetable: TrainTimetableTrajectory[];
}

export interface CorridorSimulationConfig {
  trainId: string;
  etcsLevel: EtcsLevel;
  abSplitCompare: boolean;
  cruiseSpeedKmh: number;
  targetSpeedKmh: number;
  gradePermille: number;
  adhesionMode: AdhesionMode;
  serviceDecelMs2: number;
  emergencyDecelMs2: number;
  blockLengthM: number;
  dailyTrains: number;
  stopsPerTrip: number;
  gridReceptivity: number;
  scheduledHeadwayMin: number;
  primaryDelayMin: number;
  disruptedTrainIndex: number;
  disruptionStationIndex: number;
  regenPulseActive: boolean;
  timeOfDayHours: number;
  showContours: boolean;
}

export interface FleetComparisonRow {
  readonly id: string;
  readonly name: string;
  readonly operator: string;
  readonly massTonnes: number;
  readonly maxSpeedKmh: number;
  readonly evalSpeedKmh: number;
  readonly serviceBrakeM: number;
  readonly l3Tph: number;
  readonly boostPct: number;
  readonly dailyRegenMwh: number;
  readonly catenaryKv: number;
  readonly tractionPowerMw: number;
}
