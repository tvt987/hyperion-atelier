namespace AtlasRail.Api.Models;

public sealed record RollingStockProfile(
    string Id,
    string Name,
    string Operator,
    double MassTonnes,
    double LengthM,
    double MaxSpeedKmh,
    double DavisAKn,
    double DavisBKnPerMs,
    double DavisCKnPerMs2,
    double MaxPowerMw,
    double RegenEfficiency,
    double RotatingMassFactor);

public sealed record StationNode(
    string Code,
    string Name,
    double Kilometer,
    double ElevationM,
    double DwellMinutes);

public sealed record HealthResponse(
    string Status,
    string Service,
    string Version,
    string Runtime,
    string EtcsBaseline,
    int FleetCount,
    int CorridorStations,
    string TimestampUtc);

public sealed record BrakingCurveRequest(
    string TrainId = "FRECCIAROSSA-1000",
    double CruiseSpeedKmh = 300.0,
    double TargetSpeedKmh = 0.0,
    double GradePermille = 0.0,
    string AdhesionMode = "dry",
    double ServiceDecelMs2 = 0.9,
    double EmergencyDecelMs2 = 1.2,
    double BlockLengthM = 2200.0,
    string EtcsLevel = "L3");

public sealed record DavisResistanceBreakdown(
    double RollingKn,
    double MechanicalKn,
    double AerodynamicKn,
    double GradientKn,
    double TotalResistanceKn,
    double TractionPowerMw,
    double PowerUtilizationPercent,
    double GradientDecelAdjustMs2);

public sealed record BrakingCurvePoint(
    double DistanceToEoaM,
    double PermittedKmh,
    double WarningKmh,
    double SbiKmh,
    double EbiKmh,
    double FixedBlockTargetKmh);

public sealed record BrakingCurveResponse(
    string TrainId,
    string TrainName,
    string EtcsLevel,
    string AdhesionMode,
    double AdhesionFactor,
    double CruiseSpeedKmh,
    double TargetSpeedKmh,
    double GradePermille,
    double EffectiveServiceDecelMs2,
    double EffectiveEmergencyDecelMs2,
    double ServiceBrakingDistanceM,
    double EmergencyBrakingDistanceM,
    double L2FixedBlockSpacingM,
    double L3MovingBlockSpacingM,
    double SpacingSavingsPercent,
    DavisResistanceBreakdown DavisResistance,
    IReadOnlyList<BrakingCurvePoint> CurvePoints);

public sealed record CorridorCapacityRequest(
    string TrainId = "FRECCIAROSSA-1000",
    double CruiseSpeedKmh = 300.0,
    double GradePermille = 0.0,
    string AdhesionMode = "dry",
    double ServiceDecelMs2 = 0.9,
    double BlockLengthM = 2200.0,
    int DailyTrains = 140,
    int StopsPerTrip = 4,
    double CorridorLengthKm = 180.0,
    double GridReceptivity = 0.86);

public sealed record RegenEnergySummary(
    double KineticEnergyPerStopKwh,
    double DragLossPerStopKwh,
    double PotentialEnergyPerStopKwh,
    double RecoveredPerStopKwh,
    double RecoveryRatioPercent,
    double PeakRegenPowerMw,
    double CatenaryVoltageKv,
    double TractionEnergyPerTripKwh,
    double NetEnergySavingsPercent,
    double DailyCorridorRecoveryMwh,
    double AnnualCorridorRecoveryGwh,
    double Co2AvoidedTonnesPerYear);

public sealed record SpeedHeadwayPoint(
    double SpeedKmh,
    double L2HeadwaySec,
    double L3HeadwaySec,
    double L2TrainsPerHour,
    double L3TrainsPerHour,
    double BoostPercent);

public sealed record CorridorCapacityResponse(
    string TrainId,
    string TrainName,
    double CruiseSpeedKmh,
    double BlockLengthM,
    double L2HeadwaySec,
    double L3HeadwaySec,
    double L2TrainsPerHour,
    double L3TrainsPerHour,
    double ThroughputBoostPercent,
    double ExtraTrainsPerHour,
    RegenEnergySummary RegenerativeBraking,
    IReadOnlyList<SpeedHeadwayPoint> SpeedSweep);

public sealed record TimetableRecoveryRequest(
    string TrainId = "FRECCIAROSSA-1000",
    double CruiseSpeedKmh = 300.0,
    double GradePermille = 0.0,
    double ServiceDecelMs2 = 0.9,
    double BlockLengthM = 2200.0,
    double ScheduledHeadwayMin = 5.0,
    int DisruptedTrainIndex = 1,
    int DisruptionStationIndex = 1,
    double PrimaryDelayMin = 7.5);

public sealed record StationPassTiming(
    string StationCode,
    string StationName,
    double Kilometer,
    double ScheduledMin,
    double Level2Min,
    double Level3Min,
    double DelayL2Min,
    double DelayL3Min);

public sealed record TrainTimetableTrajectory(
    string TrainNumber,
    int TrainIndex,
    bool IsPrimaryDisrupted,
    double FinalDelayL2Min,
    double FinalDelayL3Min,
    bool OnTimeSlaL2,
    bool OnTimeSlaL3,
    IReadOnlyList<StationPassTiming> Stations);

public sealed record TimetableRecoveryResponse(
    string TrainId,
    string CorridorName,
    double CorridorLengthKm,
    double PrimaryDelayMin,
    string DisruptedTrainNumber,
    string DisruptionStationCode,
    double MinHeadwayL2Min,
    double MinHeadwayL3Min,
    double TotalKnockOnDelayL2Min,
    double TotalKnockOnDelayL3Min,
    double DelayReductionPercent,
    double PunctualitySlaL2Percent,
    double PunctualitySlaL3Percent,
    string RecoveryStationCode,
    IReadOnlyList<StationNode> CorridorStations,
    IReadOnlyList<TrainTimetableTrajectory> Trains);

public sealed record RailMlExportRequest(
    string TrainId = "FRECCIAROSSA-1000",
    double CruiseSpeedKmh = 300.0,
    double GradePermille = 0.0,
    string AdhesionMode = "dry",
    double ServiceDecelMs2 = 0.9,
    double EmergencyDecelMs2 = 1.2,
    double BlockLengthM = 2200.0,
    string EtcsLevel = "L3",
    double PrimaryDelayMin = 7.5,
    int DisruptedTrainIndex = 1,
    int DisruptionStationIndex = 1,
    int DailyTrains = 140,
    double GridReceptivity = 0.86);

public sealed record MovementAuthorityPacket(
    string TrainNumber,
    int NidEngine,
    string EtcsLevel,
    string RbcId,
    int QScale,
    double PositionKm,
    double CurrentSpeedKmh,
    double PermittedSpeedKmh,
    double EbiSpeedKmh,
    double DistanceToEoaM,
    double DangerPointOverlapM,
    double SafeSeparationM,
    string SupervisionStatus,
    double RegenCatenaryKw);

public sealed record RailMlExportResponse(
    string Schema,
    string Specification,
    string CorridorId,
    string CorridorName,
    string RbcCenterId,
    string EtcsLevel,
    string TrainId,
    string TrainName,
    string ChecksumSha256,
    int ActiveTrainCount,
    double CorridorThroughputTrainsPerHour,
    double DailyRegenRecoveryMwh,
    double DelayReductionPercent,
    IReadOnlyList<MovementAuthorityPacket> MovementAuthorities,
    IReadOnlyList<TrainTimetableTrajectory> RecoveredTimetable);
