/**
 * Complete English (EN) & Vietnamese (VI) Bilingual Dictionary for QuakeSeismic v4.0.
 * Zero UI emojis — concise technical labels engineered for 0px truncation across EN & VI.
 */

import type { AlertTier, DamageState, FaultType } from '../engine/seismicPhysics';
import type { SeismicActivityPhaseId } from '../engine/seismicActivityDirector';
import type { SeismicTourStopId } from '../engine/seismicGuidedTour';
import type {
  DiurnalPresetId,
  SeismicCameraPreset,
  SeismicProbeMode,
} from '../engine/seismicBasin3dEngine';
import type { SeismicOverlayMode } from '../graphics';

export type Locale = 'en' | 'vi';
export type DrawerPanelId = 'eew' | 'lrb' | 'compare' | 'export';

export interface Translations {
  appTitle: string;
  badgeStandard: string;
  docsLauncher: string;
  apiDeterministic: string;
  apiLive: string;
  presetCodes: Record<'san_andreas' | 'tohoku' | 'hayward' | 'cascadia', string>;
  presetFull: Record<'san_andreas' | 'tohoku' | 'hayward' | 'cascadia', string>;
  drawerTabs: Record<DrawerPanelId, string>;
  openDrawerBtn: string;
  closeDrawerBtn: string;
  collapseRail: string;
  expandRail: string;
  viewport: {
    railTitle: string;
    probeTitle: string;
    probes: Record<SeismicProbeMode, string>;
    probeHint: Record<SeismicProbeMode, string>;
    overlayTitle: string;
    overlays: Record<SeismicOverlayMode, string>;
    cameras: Record<SeismicCameraPreset, string>;
    skyPresets: Record<DiurnalPresetId, string>;
    skyMoodLabels: Record<DiurnalPresetId, string>;
    pause: string;
    play: string;
    replay: string;
    resetCam: string;
    waveClock: string;
    pWaveShort: string;
    sWaveShort: string;
    fixedTower: string;
    isolatedTower: string;
    stationStatusWaiting: string;
    stationStatusP: string;
    stationStatusS: string;
    fallbackBanner: string;
    livingWorld: {
      ariaLabel: string;
      autoOff: string;
      autoOn: string;
      phases: Record<SeismicActivityPhaseId, string>;
      statusTags: Record<SeismicActivityPhaseId, string>;
    };
    tour: {
      start: string;
      activeLabel: string;
      nextStop: string;
      stops: Record<SeismicTourStopId, string>;
    };
    sound: {
      off: string;
      on: string;
      ariaToggle: string;
    };
  };
  controls: {
    faultMechanism: string;
    faultTypes: Record<FaultType, string>;
    faultLength: string;
    faultWidth: string;
    averageSlip: string;
    focalDepth: string;
    epicentralDistance: string;
    vs30Soil: string;
    detectionLatency: string;
    stories: string;
    isolatorPeriod: string;
    isolatorDamping: string;
    seismicMoment: string;
    radiatedEnergy: string;
    stressDrop: string;
    soilClass: string;
  };
  eew: {
    seismogramTitle: string;
    seismogramSubtitle: string;
    channelZ: string;
    channelN: string;
    channelE: string;
    pArrival: string;
    sArrival: string;
    warningWindow: string;
    attenuationTitle: string;
    soilPgaCurve: string;
    rockPgaCurve: string;
    mmiCurve: string;
    kinematicsTitle: string;
    hypocentralDist: string;
    spInterval: string;
    netLeadTime: string;
    blindZoneRadius: string;
    alertTiers: Record<AlertTier, string>;
    mitigationTitle: string;
    colSystem: string;
    colRequiredLead: string;
    colMargin: string;
    colStatus: string;
    statusTriggered: string;
    statusBlindZone: string;
    statusStandby: string;
    statusActiveNow: string;
    systems: Record<string, string>;
  };
  isolation: {
    headerTitle: string;
    fixedBaseCard: string;
    baseIsolatedCard: string;
    periodLabel: string;
    baseShearLabel: string;
    peakDriftLabel: string;
    roofAccelLabel: string;
    bearingDispLabel: string;
    moatClearanceLabel: string;
    driftChartTitle: string;
    spectrumTitle: string;
    limitIO: string;
    limitLS: string;
    optimizerTitle: string;
    moatBudgetLabel: string;
    optimalPairLabel: string;
    applyOptimalBtn: string;
    tableTitle: string;
    colStory: string;
    colFixedDrift: string;
    colIsoDrift: string;
    colFixedAccel: string;
    colIsoAccel: string;
    damageStates: Record<DamageState, string>;
  };
  compare: {
    title: string;
    subtitle: string;
    colEvent: string;
    colMw: string;
    colPga: string;
    colEew: string;
    colDriftCut: string;
    loadBtn: string;
    activeTag: string;
  };
  exportTab: {
    title: string;
    eventId: string;
    sha256: string;
    quakemlHash: string;
    quakemlTitle: string;
    geojsonTitle: string;
    copyXml: string;
    downloadXml: string;
    copyGeojson: string;
    downloadGeojson: string;
    copyReplayUrl: string;
    replayCopied: string;
    printReport: string;
    copied: string;
    contoursTitle: string;
    colRadius: string;
    colPga: string;
    colMmi: string;
    colEew: string;
    reportTitle: string;
  };
  shakingLabels: Record<string, string>;
  shortcuts: {
    buttonLabel: string;
    title: string;
    tabs: string;
    playPause: string;
    resetCam: string;
    toggleLang: string;
    toggleHelp: string;
    closeHint: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    appTitle: 'QUAKESEISMIC',
    badgeStandard: 'v5.0 TWIN',
    docsLauncher: 'Docs & Tech',
    apiDeterministic: 'DETERMINISTIC TWIN',
    apiLive: 'LIVE API',
    presetCodes: {
      san_andreas: 'SAF M7.3',
      tohoku: 'TOH M8.8',
      hayward: 'HAY M6.8',
      cascadia: 'CAS M8.2',
    },
    presetFull: {
      san_andreas: 'San Andreas Strike-Slip M7.3',
      tohoku: 'Tohoku Megathrust M8.8',
      hayward: 'Hayward Urban Shallow M6.8',
      cascadia: 'Cascadia Subduction M8.2',
    },
    drawerTabs: {
      eew: 'EEW',
      lrb: 'LRB Lab',
      compare: 'Compare',
      export: 'Export',
    },
    openDrawerBtn: 'Labs',
    closeDrawerBtn: 'Close',
    collapseRail: 'Hide',
    expandRail: 'Fault',
    viewport: {
      railTitle: 'FAULT & SITE',
      probeTitle: '3D Click Mode',
      probes: {
        epicenter: 'Epicenter',
        station: 'Site Vs30',
        inspect: 'Inspect',
      },
      probeHint: {
        epicenter: 'Click crust/fault to relocate rupture',
        station: 'Click basin to sample Vs30 soil',
        inspect: 'Click tower or fault to inspect',
      },
      overlayTitle: 'Crustal Layer',
      overlays: {
        wavefield: 'P/S Waves',
        shakemap: 'ShakeMap',
        vs30: 'Vs30 Basin',
        xray: 'Drift X-Ray',
      },
      cameras: {
        basin: 'Basin',
        fault: 'Fault',
        lrb: 'LRB',
        aerial: 'Aerial',
      },
      skyPresets: {
        dawn: 'Dawn',
        coastal: 'Coastal',
        golden: 'Golden',
        night: 'Night',
      },
      skyMoodLabels: {
        dawn: '06:12 DAWN',
        coastal: '15:30 COASTAL',
        golden: '17:15 GOLDEN',
        night: '20:30 NIGHT',
      },
      pause: 'Pause',
      play: 'Play',
      replay: 'Replay',
      resetCam: 'Reset',
      waveClock: 'T+',
      pWaveShort: 'P-Wave',
      sWaveShort: 'S-Wave',
      fixedTower: 'Fixed-Base',
      isolatedTower: 'LRB Isolated',
      stationStatusWaiting: 'PRE-ARRIVAL QUIET',
      stationStatusP: 'P-WAVE EEW TRIGGERED',
      stationStatusS: 'S-WAVE STRONG SHAKING',
      fallbackBanner: '2D Observatory Vector Schematic (WebGL Unavailable)',
      livingWorld: {
        ariaLabel: 'Living World Choreography',
        autoOff: 'Auto',
        autoOn: 'Auto ON',
        phases: {
          transit: '01 Urban Transit',
          eew_brake: '02 P-Wave EEW Brake',
          swave_dampen: '03 S-Wave Dampen',
          drone_inspect: '04 Drone Inspect',
        },
        statusTags: {
          transit: 'JMA TK-09 NOMINAL - 270 KM/H',
          eew_brake: 'EEW BEACON TX - GANTRY E-BRAKE',
          swave_dampen: 'LRB DAMPERS - LIDAR DRIFT SCAN',
          drone_inspect: 'DRONE LIDAR ALL-CLEAR VERIFIED',
        },
      },
      tour: {
        start: 'Tour',
        activeLabel: 'Tour',
        nextStop: 'Next Stop',
        stops: {
          eew_station: '01 JMA Borehole EEW Station & Broadcast Beacon',
          viaduct: '02 Shinkansen Signal Gantry & Braking Arcs',
          lrb_core: '03 LRB Skyscraper & S-Wave LiDAR Drone',
          basin_fault: '04 Tokyo Basin Fault & Telemetry Overview',
        },
      },
      sound: {
        off: 'Sound: OFF',
        on: 'Sound: ON',
        ariaToggle: 'Toggle Procedural Seismic Audio',
      },
    },
    controls: {
      faultMechanism: 'Mechanism',
      faultTypes: {
        strike_slip: 'Strike-Slip',
        reverse: 'Reverse',
        normal: 'Normal',
      },
      faultLength: 'Length (L)',
      faultWidth: 'Width (W)',
      averageSlip: 'Slip (D)',
      focalDepth: 'Depth (h)',
      epicentralDistance: 'Dist (R)',
      vs30Soil: 'Basin Vs30',
      detectionLatency: 'EEW Latency',
      stories: 'Tower Floors',
      isolatorPeriod: 'LRB Period',
      isolatorDamping: 'LRB Damping',
      seismicMoment: 'Moment M0',
      radiatedEnergy: 'Energy Es',
      stressDrop: 'Stress Drop',
      soilClass: 'NEHRP Soil',
    },
    eew: {
      seismogramTitle: '3-Component Accelerogram (Z/N/E)',
      seismogramSubtitle: 'Synced to 0-45s rupture clock playhead',
      channelZ: 'BHZ',
      channelN: 'BHN',
      channelE: 'BHE',
      pArrival: 'P',
      sArrival: 'S',
      warningWindow: 'EEW Lead',
      attenuationTitle: 'GMPE PGA Attenuation (5-200 km)',
      soilPgaCurve: 'Site Vs30',
      rockPgaCurve: 'Rock 760',
      mmiCurve: 'MMI',
      kinematicsTitle: 'EEW Wave Kinematics',
      hypocentralDist: 'R_hyp',
      spInterval: 'S-P Gap',
      netLeadTime: 'Net Lead',
      blindZoneRadius: 'Blind Zone',
      alertTiers: {
        CRITICAL_SHUTDOWN: 'CRITICAL SHUTDOWN',
        STRONG_WARNING: 'STRONG WARNING',
        ADVISORY: 'ADVISORY',
        MONITORING: 'MONITORING',
      },
      mitigationTitle: 'EEW Critical Infrastructure Countdown',
      colSystem: 'System',
      colRequiredLead: 'Req',
      colMargin: 'Margin',
      colStatus: 'State',
      statusTriggered: 'ARMED',
      statusBlindZone: 'BLIND',
      statusStandby: 'STANDBY',
      statusActiveNow: 'SCRAMMED',
      systems: {
        grid_substation: 'Grid Substation Breakers',
        fab_lithography: 'Fab Lithography Retract',
        gas_pipeline: 'Gas Main Isolation Valves',
        hsr_braking: 'High-Speed Rail E-Brake',
        hospital_elevators: 'Hospital Elevator Homing',
      },
    },
    isolation: {
      headerTitle: 'Fixed-Base vs Lead-Rubber Bearing (LRB)',
      fixedBaseCard: 'Fixed-Base Frame',
      baseIsolatedCard: 'LRB Isolated Twin',
      periodLabel: 'Period T',
      baseShearLabel: 'Base Shear',
      peakDriftLabel: 'Peak Drift',
      roofAccelLabel: 'Roof Accel',
      bearingDispLabel: 'LRB Stroke',
      moatClearanceLabel: 'Moat Gap',
      driftChartTitle: 'Inter-Story Drift Profile vs ASCE 7',
      spectrumTitle: 'Damped Response Spectrum Sa(T)',
      limitIO: 'IO 0.7%',
      limitLS: 'LS 2.0%',
      optimizerTitle: 'LRB Pareto Moat-vs-Drift Optimizer',
      moatBudgetLabel: 'Max Moat Budget',
      optimalPairLabel: 'Optimal LRB',
      applyOptimalBtn: 'Apply Optimal',
      tableTitle: 'Story Response Schedule',
      colStory: 'Flr',
      colFixedDrift: 'Fix %',
      colIsoDrift: 'LRB %',
      colFixedAccel: 'Fix g',
      colIsoAccel: 'LRB g',
      damageStates: {
        OPERATIONAL: 'OPERATIONAL',
        IMMEDIATE_OCCUPANCY: 'IMMEDIATE OCC.',
        LIFE_SAFETY: 'LIFE SAFETY',
        COLLAPSE_PREVENTION: 'COLLAPSE PREV.',
        STRUCTURAL_FAILURE: 'FAILURE',
      },
    },
    compare: {
      title: '4 Historical Mega-Quake Comparator',
      subtitle: 'Hanks-Kanamori, GMPE & LRB drift benchmark across 4 subduction/strike-slip events',
      colEvent: 'Scenario',
      colMw: 'Mw',
      colPga: 'PGA',
      colEew: 'EEW',
      colDriftCut: 'LRB Cut',
      loadBtn: 'Load 3D',
      activeTag: 'ACTIVE',
    },
    exportTab: {
      title: 'QuakeML 1.2, ShakeMap & A4 Report',
      eventId: 'Event ID',
      sha256: 'Bundle SHA-256',
      quakemlHash: 'QuakeML SHA-256',
      quakemlTitle: 'QuakeML 1.2 XML',
      geojsonTitle: 'RFC 7946 GeoJSON ShakeMap',
      copyXml: 'Copy',
      downloadXml: '.xml',
      copyGeojson: 'Copy',
      downloadGeojson: '.geojson',
      copyReplayUrl: 'Copy ?replay= Proof',
      replayCopied: 'Replay URL Copied',
      printReport: 'Print A4 PDF',
      copied: 'Copied',
      contoursTitle: 'Isoseismal ShakeMap Rings',
      colRadius: 'Radius',
      colPga: 'PGA',
      colMmi: 'MMI',
      colEew: 'S-P',
      reportTitle: 'Structural Seismic Resilience Report',
    },
    shakingLabels: {
      'Not Felt': 'Not Felt',
      Weak: 'Weak',
      Light: 'Light',
      Moderate: 'Moderate',
      Strong: 'Strong',
      'Very Strong': 'Very Strong',
      Severe: 'Severe',
      Violent: 'Violent',
      Extreme: 'Extreme',
    },
    shortcuts: {
      buttonLabel: 'Keys',
      title: 'Observatory Shortcuts',
      tabs: 'Open EEW / LRB / Compare / Export',
      playPause: 'Play / Pause rupture clock',
      resetCam: 'Reset 3D basin camera',
      toggleLang: 'Toggle EN / VI',
      toggleHelp: 'Toggle shortcut help',
      closeHint: 'Press Esc to close',
    },
  },
  vi: {
    appTitle: 'QUAKESEISMIC',
    badgeStandard: 'v5.0 ĐÀI ĐO',
    docsLauncher: 'Tài Liệu',
    apiDeterministic: 'MÔ PHỎNG TẤT ĐỊNH',
    apiLive: 'API TRỰC TIẾP',
    presetCodes: {
      san_andreas: 'SAF M7.3',
      tohoku: 'TOH M8.8',
      hayward: 'HAY M6.8',
      cascadia: 'CAS M8.2',
    },
    presetFull: {
      san_andreas: 'Đứt gãy San Andreas M7.3',
      tohoku: 'Siêu động đất Tohoku M8.8',
      hayward: 'Đô thị Hayward M6.8',
      cascadia: 'Hút chìm Cascadia M8.2',
    },
    drawerTabs: {
      eew: 'Cảnh báo',
      lrb: 'Cách chấn',
      compare: 'So sánh',
      export: 'Xuất file',
    },
    openDrawerBtn: 'Phân tích',
    closeDrawerBtn: 'Đóng',
    collapseRail: 'Ẩn',
    expandRail: 'Thông số',
    viewport: {
      railTitle: 'ĐỨT GÃY & NỀN',
      probeTitle: 'Chế độ chạm 3D',
      probes: {
        epicenter: 'Chấn tâm',
        station: 'Nền Vs30',
        inspect: 'Quan sát',
      },
      probeHint: {
        epicenter: 'Chạm địa tầng để dời chấn tiêu',
        station: 'Chạm bồn địa để lấy mẫu Vs30',
        inspect: 'Chạm tòa nhà hoặc mặt đứt gãy',
      },
      overlayTitle: 'Lớp địa chất',
      overlays: {
        wavefield: 'Sóng P/S',
        shakemap: 'ShakeMap',
        vs30: 'Nền Vs30',
        xray: 'Lệch X-Ray',
      },
      cameras: {
        basin: 'Bồn địa',
        fault: 'Đứt gãy',
        lrb: 'Gối LRB',
        aerial: 'Toàn cảnh',
      },
      skyPresets: {
        dawn: 'Sáng',
        coastal: 'Biển',
        golden: 'Chiều',
        night: 'Đêm',
      },
      skyMoodLabels: {
        dawn: '06:12 BÌNH MINH',
        coastal: '15:30 VEN BIỂN',
        golden: '17:15 HOÀNG HÔN',
        night: '20:30 BAN ĐÊM',
      },
      pause: 'Dừng',
      play: 'Chạy',
      replay: 'Phát lại',
      resetCam: 'Đặt lại',
      waveClock: 'T+',
      pWaveShort: 'Sóng P',
      sWaveShort: 'Sóng S',
      fixedTower: 'Ngàm cứng',
      isolatedTower: 'Cách chấn LRB',
      stationStatusWaiting: 'TRƯỚC KHI SÓNG TỚI',
      stationStatusP: 'SÓNG P KÍCH HOẠT EEW',
      stationStatusS: 'SÓNG S RUNG LẮC MẠNH',
      fallbackBanner: 'Sơ Đồ Vector 2D (Không Có WebGL)',
      livingWorld: {
        ariaLabel: 'Kịch Bản Thế Giới Sống 3D',
        autoOff: 'Tự động',
        autoOn: 'Tự động BẬT',
        phases: {
          transit: '01 Đô Thị & Tàu Shinkansen',
          eew_brake: '02 Sóng P & Phanh Tàu Tự Động',
          swave_dampen: '03 Giảm Chấn LRB & Quét LiDAR',
          drone_inspect: '04 Drone Kiểm Định An Toàn',
        },
        statusTags: {
          transit: 'TRẠM JMA TK-09 - 270 KM/H',
          eew_brake: 'PHÁT EEW - CỔNG PHANH KHẨN',
          swave_dampen: 'GỐI LRB - DRONE QUÉT LIDAR',
          drone_inspect: 'DRONE LIDAR XÁC NHẬN AN TOÀN',
        },
      },
      tour: {
        start: 'Tham Quan',
        activeLabel: 'Tham Quan',
        nextStop: 'Điểm Tiếp',
        stops: {
          eew_station: '01 Trạm Địa Chấn Hố Khoan JMA & Đèn Phát Sóng EEW',
          viaduct: '02 Cổng Tín Hiệu Phanh Khẩn Shinkansen',
          lrb_core: '03 Tháp Cách Chấn LRB & Drone Quét LiDAR',
          basin_fault: '04 Toàn Cảnh Đứt Gãy Bồn Địa Tokyo',
        },
      },
      sound: {
        off: 'Âm Thanh: TẮT',
        on: 'Âm Thanh: BẬT',
        ariaToggle: 'Bật/Tắt Âm Thanh Địa Chấn Thủ Tục',
      },
    },
    controls: {
      faultMechanism: 'Cơ chế',
      faultTypes: {
        strike_slip: 'Trượt bằng',
        reverse: 'Nghịch',
        normal: 'Thuận',
      },
      faultLength: 'Dài (L)',
      faultWidth: 'Rộng (W)',
      averageSlip: 'Trượt (D)',
      focalDepth: 'Sâu (h)',
      epicentralDistance: 'Cự ly (R)',
      vs30Soil: 'Nền Vs30',
      detectionLatency: 'Độ trễ EEW',
      stories: 'Số tầng',
      isolatorPeriod: 'Chu kỳ LRB',
      isolatorDamping: 'Độ cản LRB',
      seismicMoment: 'Mô-men M0',
      radiatedEnergy: 'Năng lượng',
      stressDrop: 'Ứng suất',
      soilClass: 'Đất NEHRP',
    },
    eew: {
      seismogramTitle: 'Gia tốc đồ 3 thành phần (Z/N/E)',
      seismogramSubtitle: 'Đồng bộ con trỏ đồng hồ đứt gãy 0-45s',
      channelZ: 'BHZ',
      channelN: 'BHN',
      channelE: 'BHE',
      pArrival: 'P',
      sArrival: 'S',
      warningWindow: 'Cảnh báo',
      attenuationTitle: 'Suy hao PGA theo GMPE (5-200 km)',
      soilPgaCurve: 'Nền Vs30',
      rockPgaCurve: 'Đá 760',
      mmiCurve: 'MMI',
      kinematicsTitle: 'Động học sóng EEW',
      hypocentralDist: 'R_hyp',
      spInterval: 'Hiệu S-P',
      netLeadTime: 'Thời gian',
      blindZoneRadius: 'Vùng mù',
      alertTiers: {
        CRITICAL_SHUTDOWN: 'NGẮT KHẨN CẤP',
        STRONG_WARNING: 'CẢNH BÁO MẠNH',
        ADVISORY: 'KHUYẾN CÁO',
        MONITORING: 'GIÁM SÁT',
      },
      mitigationTitle: 'Đếm ngược tự ngắt hạ tầng EEW',
      colSystem: 'Hạ tầng',
      colRequiredLead: 'Cần',
      colMargin: 'Dư',
      colStatus: 'Trạng thái',
      statusTriggered: 'SẴN SÀNG',
      statusBlindZone: 'VÙNG MÙ',
      statusStandby: 'CHỜ',
      statusActiveNow: 'ĐÃ NGẮT',
      systems: {
        grid_substation: 'Cắt trạm biến áp lưới điện',
        fab_lithography: 'Thu đầu quang khắc bán dẫn',
        gas_pipeline: 'Khóa van khí đốt chính',
        hsr_braking: 'Phanh khẩn tàu cao tốc',
        hospital_elevators: 'Hồi thang máy bệnh viện',
      },
    },
    isolation: {
      headerTitle: 'Móng ngàm cứng vs Gối cao su lõi chì (LRB)',
      fixedBaseCard: 'Móng ngàm cứng',
      baseIsolatedCard: 'Cách chấn LRB',
      periodLabel: 'Chu kỳ T',
      baseShearLabel: 'Cắt đáy',
      peakDriftLabel: 'Lệch tầng',
      roofAccelLabel: 'Gia tốc mái',
      bearingDispLabel: 'Hành trình LRB',
      moatClearanceLabel: 'Khe hào',
      driftChartTitle: 'Độ lệch tầng theo chuẩn ASCE 7',
      spectrumTitle: 'Phổ gia tốc đàn hồi Sa(T)',
      limitIO: 'IO 0.7%',
      limitLS: 'LS 2.0%',
      optimizerTitle: 'Tối ưu Pareto khe hào - độ lệch LRB',
      moatBudgetLabel: 'Giới hạn khe hào',
      optimalPairLabel: 'LRB tối ưu',
      applyOptimalBtn: 'Áp dụng tối ưu',
      tableTitle: 'Bảng động lực học từng tầng',
      colStory: 'Tầng',
      colFixedDrift: 'Cứng %',
      colIsoDrift: 'LRB %',
      colFixedAccel: 'Cứng g',
      colIsoAccel: 'LRB g',
      damageStates: {
        OPERATIONAL: 'BÌNH THƯỜNG',
        IMMEDIATE_OCCUPANCY: 'DÙNG NGAY',
        LIFE_SAFETY: 'AN TOÀN',
        COLLAPSE_PREVENTION: 'CHỐNG SỤP',
        STRUCTURAL_FAILURE: 'PHÁ HOẠI',
      },
    },
    compare: {
      title: 'So sánh 4 siêu động đất lịch sử',
      subtitle: 'Đối chiếu Hanks-Kanamori, GMPE và hiệu quả giảm lệch tầng LRB',
      colEvent: 'Kịch bản',
      colMw: 'Mw',
      colPga: 'PGA',
      colEew: 'EEW',
      colDriftCut: 'Giảm lệch',
      loadBtn: 'Nạp 3D',
      activeTag: 'ĐANG CHỌN',
    },
    exportTab: {
      title: 'QuakeML 1.2, ShakeMap & Báo cáo A4',
      eventId: 'Mã sự kiện',
      sha256: 'SHA-256 Gói',
      quakemlHash: 'SHA-256 XML',
      quakemlTitle: 'Bản tin QuakeML 1.2 XML',
      geojsonTitle: 'GeoJSON ShakeMap RFC 7946',
      copyXml: 'Chép',
      downloadXml: '.xml',
      copyGeojson: 'Chép',
      downloadGeojson: '.geojson',
      copyReplayUrl: 'Chép ?replay= SHA-256',
      replayCopied: 'Đã chép Replay',
      printReport: 'In PDF A4',
      copied: 'Đã chép',
      contoursTitle: 'Vòng đẳng chấn ShakeMap',
      colRadius: 'Bán kính',
      colPga: 'PGA',
      colMmi: 'MMI',
      colEew: 'S-P',
      reportTitle: 'Báo Cáo Khả Năng Chống Chịu Địa Chấn Kết Cấu',
    },
    shakingLabels: {
      'Not Felt': 'Không cảm nhận',
      Weak: 'Yếu',
      Light: 'Nhẹ',
      Moderate: 'Trung bình',
      Strong: 'Mạnh',
      'Very Strong': 'Rất mạnh',
      Severe: 'Nghiêm trọng',
      Violent: 'Dữ dội',
      Extreme: 'Cực đoan',
    },
    shortcuts: {
      buttonLabel: 'Phím',
      title: 'Phím tắt đài quan trắc',
      tabs: 'Mở Cảnh báo / Cách chấn / So sánh / Xuất',
      playPause: 'Chạy / Dừng đồng hồ đứt gãy',
      resetCam: 'Đặt lại góc nhìn bồn địa 3D',
      toggleLang: 'Chuyển ngôn ngữ EN / VI',
      toggleHelp: 'Bật / Tắt bảng phím tắt',
      closeHint: 'Nhấn Esc để đóng',
    },
  },
};
