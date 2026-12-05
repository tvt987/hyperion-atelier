import {
  computeBrakingCurve,
  computeCorridorCapacity,
  FLEET_CATALOG,
  GOTTHARD_STATIONS,
} from './etcsEngine';
import type {
  BrakingCurveResponse,
  CorridorCapacityResponse,
  CorridorSimulationConfig,
  FleetComparisonRow,
  InjectedIncident,
  RailMlExportResponse,
} from './types';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateRailMl32Xml(
  railMl: RailMlExportResponse,
  braking: BrakingCurveResponse,
  capacity: CorridorCapacityResponse,
  incident: InjectedIncident | null = null,
): string {
  const stationLines = GOTTHARD_STATIONS.map(
    (st) =>
      `      <operationalPoint id="op_${st.code}" code="${st.code}" name="${escapeXml(st.name)}" km="${st.kilometer.toFixed(1)}" elevationM="${st.elevationM.toFixed(0)}" dwellMin="${st.dwellMinutes.toFixed(1)}" />`,
  ).join('\n');

  const maLines = railMl.movementAuthorities
    .map(
      (ma) =>
        `      <movementAuthorityPacket15 train="${ma.trainNumber}" nidEngine="${ma.nidEngine}" level="${ma.etcsLevel}" rbc="${ma.rbcId}" positionKm="${ma.positionKm.toFixed(2)}" vActualKmh="${ma.currentSpeedKmh.toFixed(1)}" vPermittedKmh="${ma.permittedSpeedKmh.toFixed(1)}" vEbiKmh="${ma.ebiSpeedKmh.toFixed(1)}" dEoaM="${ma.distanceToEoaM.toFixed(1)}" overlapSvlM="${ma.dangerPointOverlapM.toFixed(1)}" safeSepM="${ma.safeSeparationM.toFixed(1)}" regenKw="${ma.regenCatenaryKw.toFixed(1)}" status="${ma.supervisionStatus}" />`,
    )
    .join('\n');

  const incidentXml = incident
    ? `\n    <activeIncident id="${escapeXml(incident.id)}" type="${incident.kind.toUpperCase()}" target="${escapeXml(incident.targetLabel)}" km="${incident.kmPosition.toFixed(1)}"${incident.speedLimitKmh !== undefined ? ` tsrKmh="${incident.speedLimitKmh}"` : ''} />`
    : '';

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<railml version="3.2" xmlns="https://www.railml.org/schemas/3.2">',
    '  <metadata>',
    `    <corridorId>${railMl.corridorId}</corridorId>`,
    `    <corridorName>${escapeXml(railMl.corridorName)}</corridorName>`,
    `    <specification>${escapeXml(railMl.specification)}</specification>`,
    `    <rbcCenterId>${railMl.rbcCenterId}</rbcCenterId>`,
    `    <checksumSha256>${railMl.checksumSha256}</checksumSha256>`,
    '  </metadata>',
    '  <infrastructure>',
    '    <operationalPoints>',
    stationLines,
    '    </operationalPoints>',
    `    <electrification system="25kV-50Hz-AC" standard="EN-50163" maxCeilingKv="27.5" modeledBusKv="${capacity.regenerativeBraking.catenaryVoltageKv.toFixed(2)}" dailyRegenMwh="${capacity.regenerativeBraking.dailyCorridorRecoveryMwh.toFixed(2)}" />`,
    '  </infrastructure>',
    '  <interlocking>',
    `    <etcsSupervision level="${railMl.etcsLevel}" adhesion="${braking.adhesionMode}" mu="${braking.adhesionFactor.toFixed(2)}" serviceBrakeDistM="${braking.serviceBrakingDistanceM.toFixed(1)}" ebiDistM="${braking.emergencyBrakingDistanceM.toFixed(1)}" l3ThroughputTph="${capacity.l3TrainsPerHour.toFixed(2)}" l2ThroughputTph="${capacity.l2TrainsPerHour.toFixed(2)}" boostPercent="${capacity.throughputBoostPercent.toFixed(2)}">`,
    maLines,
    '    </etcsSupervision>' + incidentXml,
    '  </interlocking>',
    '</railml>',
  ].join('\n');
}

const STATION_WGS84: Readonly<Record<string, readonly [number, number]>> = {
  ZUE: [8.5402, 47.3779],
  ZUG: [8.5495, 47.0491],
  GOT: [8.6502, 46.8211],
  BEL: [9.0294, 46.1955],
  LUG: [8.947, 46.0055],
};

function interpolateCorridorWgs84(km: number): [number, number] {
  const clamped = Math.max(0, Math.min(180, km));
  for (let i = 1; i < GOTTHARD_STATIONS.length; i++) {
    const a = GOTTHARD_STATIONS[i - 1];
    const b = GOTTHARD_STATIONS[i];
    if (clamped <= b.kilometer) {
      const t = (clamped - a.kilometer) / Math.max(b.kilometer - a.kilometer, 1e-4);
      const ca = STATION_WGS84[a.code];
      const cb = STATION_WGS84[b.code];
      return [
        Number((ca[0] + (cb[0] - ca[0]) * t).toFixed(5)),
        Number((ca[1] + (cb[1] - ca[1]) * t).toFixed(5)),
      ];
    }
  }
  return [8.947, 46.0055];
}

export interface CorridorGeoJsonCollection {
  readonly type: 'FeatureCollection';
  readonly name: string;
  readonly properties: {
    readonly corridorId: string;
    readonly etcsLevel: string;
    readonly checksumSha256: string;
    readonly throughputBoostPercent: number;
    readonly catenaryVoltageKv: number;
  };
  readonly features: Array<{
    readonly type: 'Feature';
    readonly id: string;
    readonly geometry:
      | { readonly type: 'LineString'; readonly coordinates: Array<[number, number]> }
      | { readonly type: 'Point'; readonly coordinates: [number, number] };
    readonly properties: Record<string, string | number | boolean>;
  }>;
}

export function generateCorridorGeoJson(
  railMl: RailMlExportResponse,
  braking: BrakingCurveResponse,
  capacity: CorridorCapacityResponse,
  incident: InjectedIncident | null = null,
): CorridorGeoJsonCollection {
  const trackCoords: Array<[number, number]> = GOTTHARD_STATIONS.map((s) => [
    STATION_WGS84[s.code][0],
    STATION_WGS84[s.code][1],
  ]);

  const features: CorridorGeoJsonCollection['features'] = [
    {
      type: 'Feature',
      id: 'corridor-alignment-gotthard',
      geometry: { type: 'LineString', coordinates: trackCoords },
      properties: {
        category: 'hsr-corridor',
        name: railMl.corridorName,
        etcsLevel: railMl.etcsLevel,
        lengthKm: 180,
        serviceBrakingDistanceM: braking.serviceBrakingDistanceM,
        l3MovingBlockSpacingM: braking.l3MovingBlockSpacingM,
        l2FixedBlockSpacingM: braking.l2FixedBlockSpacingM,
      },
    },
  ];

  for (const st of GOTTHARD_STATIONS) {
    const coord = STATION_WGS84[st.code];
    features.push({
      type: 'Feature',
      id: `station-${st.code.toLowerCase()}`,
      geometry: { type: 'Point', coordinates: [coord[0], coord[1]] },
      properties: {
        category: 'station',
        code: st.code,
        name: st.name,
        kilometer: st.kilometer,
        elevationM: st.elevationM,
      },
    });
  }

  for (const ma of railMl.movementAuthorities) {
    features.push({
      type: 'Feature',
      id: `train-${ma.trainNumber.toLowerCase()}`,
      geometry: { type: 'Point', coordinates: interpolateCorridorWgs84(ma.positionKm) },
      properties: {
        category: 'active-consist',
        trainNumber: ma.trainNumber,
        nidEngine: ma.nidEngine,
        etcsLevel: ma.etcsLevel,
        positionKm: ma.positionKm,
        currentSpeedKmh: ma.currentSpeedKmh,
        permittedSpeedKmh: ma.permittedSpeedKmh,
        distanceToEoaM: ma.distanceToEoaM,
        regenCatenaryKw: ma.regenCatenaryKw,
        supervisionStatus: ma.supervisionStatus,
      },
    });
  }

  if (incident) {
    features.push({
      type: 'Feature',
      id: `incident-${incident.id}`,
      geometry: { type: 'Point', coordinates: interpolateCorridorWgs84(incident.kmPosition) },
      properties: {
        category: 'injected-incident',
        kind: incident.kind,
        targetLabel: incident.targetLabel,
        kmPosition: incident.kmPosition,
        speedLimitKmh: incident.speedLimitKmh ?? 0,
      },
    });
  }

  return {
    type: 'FeatureCollection',
    name: 'gotthard-alpine-etcs-corridor',
    properties: {
      corridorId: railMl.corridorId,
      etcsLevel: railMl.etcsLevel,
      checksumSha256: railMl.checksumSha256,
      throughputBoostPercent: capacity.throughputBoostPercent,
      catenaryVoltageKv: capacity.regenerativeBraking.catenaryVoltageKv,
    },
    features,
  };
}

export function buildFleetComparatorRows(config: CorridorSimulationConfig): FleetComparisonRow[] {
  return FLEET_CATALOG.map((train) => {
    const evalSpeed = Math.min(config.cruiseSpeedKmh, train.maxSpeedKmh);
    const curve = computeBrakingCurve({
      trainId: train.id,
      cruiseSpeedKmh: evalSpeed,
      targetSpeedKmh: Math.min(config.targetSpeedKmh, evalSpeed),
      gradePermille: config.gradePermille,
      adhesionMode: config.adhesionMode,
      serviceDecelMs2: config.serviceDecelMs2,
      emergencyDecelMs2: config.emergencyDecelMs2,
      blockLengthM: config.blockLengthM,
      etcsLevel: config.etcsLevel,
    });
    const cap = computeCorridorCapacity({
      trainId: train.id,
      cruiseSpeedKmh: evalSpeed,
      gradePermille: config.gradePermille,
      adhesionMode: config.adhesionMode,
      serviceDecelMs2: config.serviceDecelMs2,
      blockLengthM: config.blockLengthM,
      dailyTrains: config.dailyTrains,
      stopsPerTrip: config.stopsPerTrip,
      corridorLengthKm: 180.0,
      gridReceptivity: config.gridReceptivity,
    });

    return {
      id: train.id,
      name: train.name,
      operator: train.operator,
      massTonnes: train.massTonnes,
      maxSpeedKmh: train.maxSpeedKmh,
      evalSpeedKmh: evalSpeed,
      serviceBrakeM: curve.serviceBrakingDistanceM,
      l3Tph: cap.l3TrainsPerHour,
      boostPct: cap.throughputBoostPercent,
      dailyRegenMwh: cap.regenerativeBraking.dailyCorridorRecoveryMwh,
      catenaryKv: cap.regenerativeBraking.catenaryVoltageKv,
      tractionPowerMw: curve.davisResistance.tractionPowerMw,
    };
  });
}
