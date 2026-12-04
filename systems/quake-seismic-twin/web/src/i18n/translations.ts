/**
 * Complete English (EN) & Vietnamese (VI) Bilingual Dictionary for QuakeSeismic v3.0.
 * Zero UI emojis — crisp technical observatory terminology.
 */

import type { AlertTier, DamageState, FaultType } from '../engine/seismicPhysics';

export type Locale = 'en' | 'vi';

export interface Translations {
  appTitle: string;
  appSubtitle: string;
  badgeStandard: string;
  presetLabel: string;
  presets: Record<'san_andreas' | 'tohoku' | 'hayward' | 'cascadia', string>;
  tabs: {
    fault3d: string;
    seismogram: string;
    isolation: string;
    quakeml: string;
  };
  kpis: {
    momentMagnitude: string;
    pga: string;
    mmiIntensity: string;
    eewLead: string;
    driftReduction: string;
    pgv: string;
    soilAmp: string;
    ruptureDuration: string;
  };
  viewport: {
    title: string;
    subtitle: string;
    camBasin: string;
    camFault: string;
    camSkyline: string;
    pause: string;
    resume: string;
    replay: string;
    resetCam: string;
    waveClock: string;
    pWaveLabel: string;
    sWaveLabel: string;
    epicenterLabel: string;
    fixedTower: string;
    isolatedTower: string;
    stationStatusWaiting: string;
    stationStatusP: string;
    stationStatusS: string;
    fallbackBanner: string;
    dragHint: string;
  };
  controls: {
    sectionTitle: string;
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
    attenuationSubtitle: string;
    soilPgaCurve: string;
    rockPgaCurve: string;
    mmiCurve: string;
    stationMarker: string;
    distanceAxis: string;
    pgaAxis: string;
    mmiAxis: string;
    kinematicsTitle: string;
    hypocentralDist: string;
    spInterval: string;
    netLeadTime: string;
    blindZoneRadius: string;
    surfaceWaveArrival: string;
    alertTierLabel: string;
    alertTiers: Record<AlertTier, string>;
    mitigationTitle: string;
    mitigationSubtitle: string;
    colSystem: string;
    colRequiredLead: string;
    colMargin: string;
    colStatus: string;
    statusTriggered: string;
    statusBlindZone: string;
    statusStandby: string;
    systems: Record<string, string>;
  };
  isolation: {
    headerTitle: string;
    headerSubtitle: string;
    fixedBaseCard: string;
    baseIsolatedCard: string;
    periodLabel: string;
    baseShearLabel: string;
    peakDriftLabel: string;
    roofAccelLabel: string;
    damageStateLabel: string;
    bearingDispLabel: string;
    moatClearanceLabel: string;
    periodShiftLabel: string;
    driftChartTitle: string;
    driftChartSubtitle: string;
    spectrumTitle: string;
    spectrumSubtitle: string;
    limitIO: string;
    limitLS: string;
    tuningTitle: string;
    tableTitle: string;
    colStory: string;
    colElev: string;
    colFixedDisp: string;
    colIsoDisp: string;
    colFixedDrift: string;
    colIsoDrift: string;
    colFixedAccel: string;
    colIsoAccel: string;
    damageStates: Record<DamageState, string>;
  };
  exportTab: {
    title: string;
    subtitle: string;
    eventId: string;
    sha256: string;
    quakemlTitle: string;
    geojsonTitle: string;
    copyXml: string;
    downloadXml: string;
    copyGeojson: string;
    downloadGeojson: string;
    copied: string;
    contoursTitle: string;
    colRadius: string;
    colPga: string;
    colPgv: string;
    colMmi: string;
    colEew: string;
    apiTitle: string;
    apiSubtitle: string;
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
  footerNote: string;
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    appTitle: 'QUAKESEISMIC',
    appSubtitle: '3D Tectonic Rupture, EEW ShakeMap & Base-Isolation Observatory Twin',
    badgeStandard: 'v3.0 OBSERVATORY',
    presetLabel: 'FAULT SCENARIO',
    presets: {
      san_andreas: 'San Andreas M7.3',
      tohoku: 'Tohoku M8.8',
      hayward: 'Hayward Urban M6.8',
      cascadia: 'Cascadia M8.2',
    },
    tabs: {
      fault3d: '01 3D Fault & Wavefront',
      seismogram: '02 Seismogram & EEW',
      isolation: '03 Base Isolation Twin',
      quakeml: '04 QuakeML & Export',
    },
    kpis: {
      momentMagnitude: 'Moment Magnitude',
      pga: 'Peak Ground Accel',
      mmiIntensity: 'ShakeMap Intensity',
      eewLead: 'EEW Net Lead Time',
      driftReduction: 'Peak Drift Reduction',
      pgv: 'Peak Ground Velocity',
      soilAmp: 'Basin Amplification',
      ruptureDuration: 'Rupture Duration',
    },
    viewport: {
      title: '3D Tectonic Basin & Dual-Tower Seismic Response',
      subtitle: 'Live P-wave (indigo) and S-wave (coral) wavefront propagation from fault hypocenter to station',
      camBasin: 'BASIN',
      camFault: 'FAULT',
      camSkyline: 'SKYLINE',
      pause: 'Pause',
      resume: 'Resume',
      replay: 'Replay Rupture',
      resetCam: 'Reset Cam',
      waveClock: 'ELAPSED',
      pWaveLabel: 'P-Wave (Primary)',
      sWaveLabel: 'S-Wave (Shear)',
      epicenterLabel: 'Epicenter',
      fixedTower: 'Fixed-Base',
      isolatedTower: 'Base-Isolated (LRB)',
      stationStatusWaiting: 'PRE-ARRIVAL QUIET',
      stationStatusP: 'P-WAVE EEW TRIGGERED',
      stationStatusS: 'S-WAVE STRONG SHAKING',
      fallbackBanner: '2D Observatory Vector Schematic (WebGL Unavailable)',
      dragHint: 'Orbit: Drag | Zoom: Scroll | Presets: Top-Right',
    },
    controls: {
      sectionTitle: 'Fault Rupture & Site Telemetry Controls',
      faultMechanism: 'Fault Mechanism',
      faultTypes: {
        strike_slip: 'Strike-Slip',
        reverse: 'Reverse / Thrust',
        normal: 'Normal Dip-Slip',
      },
      faultLength: 'Fault Length (L)',
      faultWidth: 'Fault Width (W)',
      averageSlip: 'Average Slip (D)',
      focalDepth: 'Focal Depth (h)',
      epicentralDistance: 'Station Distance (R)',
      vs30Soil: 'Basin Soil Vs30',
      detectionLatency: 'EEW Detection Latency',
      stories: 'Building Height',
      isolatorPeriod: 'LRB Period (Tb)',
      isolatorDamping: 'LRB Damping',
      seismicMoment: 'Seismic Moment M0',
      radiatedEnergy: 'Radiated Energy Es',
      stressDrop: 'Brune Stress Drop',
      soilClass: 'NEHRP Site Class',
    },
    eew: {
      seismogramTitle: '3-Component Broadband Accelerogram (Z / N / E)',
      seismogramSubtitle: 'Vertical P-wave onset triggers EEW alert before destructive horizontal S-wave arrival',
      channelZ: 'BHZ Vertical',
      channelN: 'BHN North-South',
      channelE: 'BHE East-West',
      pArrival: 'P-Arrival',
      sArrival: 'S-Wave Onset',
      warningWindow: 'EEW Warning Window',
      attenuationTitle: 'GMPE PGA Attenuation & MMI Intensity (5-200 km)',
      attenuationSubtitle: 'Alluvial Vs30 site amplification vs NEHRP B/C reference rock (760 m/s)',
      soilPgaCurve: 'Site PGA (Vs30)',
      rockPgaCurve: 'Rock PGA (760 m/s)',
      mmiCurve: 'MMI Intensity',
      stationMarker: 'Active Station',
      distanceAxis: 'Epicentral Distance (km)',
      pgaAxis: 'PGA (g)',
      mmiAxis: 'MMI (I-X)',
      kinematicsTitle: 'Wave Arrival Kinematics',
      hypocentralDist: 'Hypocentral Distance',
      spInterval: 'Raw S-P Interval',
      netLeadTime: 'Net Actionable Lead',
      blindZoneRadius: 'Epicentral Blind Zone',
      surfaceWaveArrival: 'Surface Wave Arrival',
      alertTierLabel: 'Alert Classification',
      alertTiers: {
        CRITICAL_SHUTDOWN: 'CRITICAL SHUTDOWN',
        STRONG_WARNING: 'STRONG WARNING',
        ADVISORY: 'ADVISORY',
        MONITORING: 'MONITORING',
      },
      mitigationTitle: 'Automated EEW Industrial Protection Matrix',
      mitigationSubtitle: 'Actuation readiness computed from net S-P warning margin after detection latency',
      colSystem: 'Protected Infrastructure',
      colRequiredLead: 'Required Lead',
      colMargin: 'Time Margin',
      colStatus: 'Actuation State',
      statusTriggered: 'TRIGGERED',
      statusBlindZone: 'BLIND ZONE',
      statusStandby: 'STANDBY',
      systems: {
        grid_substation: 'Grid Substation Breaker Arming',
        fab_lithography: 'Semiconductor Lithography Retract',
        gas_pipeline: 'Gas Main & Chemical Valve Isolation',
        hsr_braking: 'High-Speed Rail Emergency Braking',
        hospital_elevators: 'Hospital Surgical & Elevator Homing',
      },
    },
    isolation: {
      headerTitle: 'MDOF Structural Dynamics: Fixed-Base vs Lead-Rubber Base Isolation',
      headerSubtitle: 'Period elongation and 20% LRB hysteretic damping decouple superstructure from resonance',
      fixedBaseCard: 'Conventional Fixed-Base Frame',
      baseIsolatedCard: 'Lead-Rubber Base-Isolated Twin',
      periodLabel: 'Fundamental Period',
      baseShearLabel: 'Design Base Shear',
      peakDriftLabel: 'Peak Inter-Story Drift',
      roofAccelLabel: 'Peak Roof Acceleration',
      damageStateLabel: 'FEMA 356 Performance',
      bearingDispLabel: 'LRB Bearing Stroke',
      moatClearanceLabel: 'Seismic Moat Clearance',
      periodShiftLabel: 'Period Elongation Ratio',
      driftChartTitle: 'Inter-Story Drift Profile vs ASCE 7 Thresholds',
      driftChartSubtitle: 'Peak inter-story drift ratio (%) across building height',
      spectrumTitle: 'Damped Elastic Acceleration Response Spectrum Sa(T)',
      spectrumSubtitle: 'Shifting structural period off the short-period plateau slashes seismic force demand',
      limitIO: 'IO 0.7%',
      limitLS: 'Life Safety 2.0%',
      tuningTitle: 'Base Isolator Engineering Tuning',
      tableTitle: 'Per-Story MDOF Telemetry Schedule',
      colStory: 'Floor',
      colElev: 'Elev (m)',
      colFixedDisp: 'Fixed Disp (cm)',
      colIsoDisp: 'Iso Disp (cm)',
      colFixedDrift: 'Fixed Drift (%)',
      colIsoDrift: 'Iso Drift (%)',
      colFixedAccel: 'Fixed Accel (g)',
      colIsoAccel: 'Iso Accel (g)',
      damageStates: {
        OPERATIONAL: 'OPERATIONAL',
        IMMEDIATE_OCCUPANCY: 'IMMEDIATE OCCUPANCY',
        LIFE_SAFETY: 'LIFE SAFETY',
        COLLAPSE_PREVENTION: 'COLLAPSE PREVENTION',
        STRUCTURAL_FAILURE: 'STRUCTURAL FAILURE',
      },
    },
    exportTab: {
      title: 'QuakeML 1.2 XML & RFC 7946 GeoJSON ShakeMap Export',
      subtitle: 'Deterministic observatory deliverables with canonical SHA-256 verification digest',
      eventId: 'Public Event ID',
      sha256: 'SHA-256 Digest',
      quakemlTitle: 'QuakeML 1.2 XML Event Bulletin',
      geojsonTitle: 'GeoJSON ShakeMap FeatureCollection',
      copyXml: 'Copy XML',
      downloadXml: 'Download .xml',
      copyGeojson: 'Copy GeoJSON',
      downloadGeojson: 'Download .geojson',
      copied: 'Copied',
      contoursTitle: 'Isoseismal ShakeMap Ring Summary',
      colRadius: 'Radius (km)',
      colPga: 'Site PGA (g)',
      colPgv: 'PGV (cm/s)',
      colMmi: 'MMI Scale',
      colEew: 'Raw S-P (s)',
      apiTitle: 'FastAPI Microservice REST Contract',
      apiSubtitle: 'Exact 1:1 backend parity at http://127.0.0.1:8059 (Python 3.12 + Pydantic v2)',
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
      buttonLabel: 'Shortcuts',
      title: 'Studio Keyboard Shortcuts',
      tabs: 'Switch observatory tabs',
      playPause: 'Play / Pause seismic wavefront',
      resetCam: 'Reset 3D basin camera smoothly',
      toggleLang: 'Toggle EN / VI language',
      toggleHelp: 'Toggle shortcut legend',
      closeHint: 'Press Esc to close',
    },
    footerNote:
      'QuakeSeismic v3.0 Digital Twin — Hanks-Kanamori Mw, Vs30 GMPE, EEW Kinematics & LRB MDOF Engine (1:1 FastAPI / TypeScript Parity)',
  },
  vi: {
    appTitle: 'QUAKESEISMIC',
    appSubtitle: 'Bản Sao Số Đứt Gãy Kiến Tạo 3D, Cảnh Báo Sớm EEW & Cách Chấn Móng',
    badgeStandard: 'ĐÀI QUAN TRẮC v3.0',
    presetLabel: 'KỊCH BẢN ĐỨT GÃY',
    presets: {
      san_andreas: 'San Andreas M7.3',
      tohoku: 'Tohoku M8.8',
      hayward: 'Đô Thị Hayward M6.8',
      cascadia: 'Hút Chìm Cascadia M8.2',
    },
    tabs: {
      fault3d: '01 Đứt Gãy 3D & Sóng Địa Chấn',
      seismogram: '02 Địa Chấn Đồ & EEW',
      isolation: '03 Bản Sao Cách Chấn Móng',
      quakeml: '04 Xuất QuakeML & ShakeMap',
    },
    kpis: {
      momentMagnitude: 'Độ Lớn Mô-men Mw',
      pga: 'Gia Tốc Nền Cực Đại',
      mmiIntensity: 'Cường Độ ShakeMap',
      eewLead: 'Thời Gian Cảnh Báo EEW',
      driftReduction: 'Giảm Chuyển Vị Tầng',
      pgv: 'Vận Tốc Nền Cực Đại',
      soilAmp: 'Khuếch Đại Nền Đất',
      ruptureDuration: 'Thời Lượng Đứt Gãy',
    },
    viewport: {
      title: 'Bồn Địa Kiến Tạo 3D & Phản Ứng Tòa Nhà Đôi',
      subtitle: 'Lan truyền trực tiếp sóng P (chàm) và sóng S (đỏ san hô) từ chấn tiêu tới trạm đo đô thị',
      camBasin: 'BỒN ĐỊA',
      camFault: 'ĐỨT GÃY',
      camSkyline: 'TÒA NHÀ',
      pause: 'Tạm Dừng',
      resume: 'Tiếp Tục',
      replay: 'Phát Lại Đứt Gãy',
      resetCam: 'Đặt Lại Góc',
      waveClock: 'THỜI GIAN',
      pWaveLabel: 'Sóng P (Sơ Cấp)',
      sWaveLabel: 'Sóng S (Cắt Ngang)',
      epicenterLabel: 'Chấn Tâm',
      fixedTower: 'Móng Ngàm Cứng',
      isolatedTower: 'Cách Chấn LRB',
      stationStatusWaiting: 'TRƯỚC KHI SÓNG TỚI',
      stationStatusP: 'SÓNG P ĐÃ KÍCH HOẠT EEW',
      stationStatusS: 'SÓNG S RUNG LẮC MẠNH',
      fallbackBanner: 'Sơ Đồ Vector Đài Quan Trắc 2D (Không Có WebGL)',
      dragHint: 'Xoay: Kéo Chuột | Thu Phóng: Cuộn | Góc Nhìn: Góc Phải',
    },
    controls: {
      sectionTitle: 'Thông Số Đứt Gãy & Nền Đất Trạm Đo',
      faultMechanism: 'Cơ Chế Đứt Gãy',
      faultTypes: {
        strike_slip: 'Trượt Bằng',
        reverse: 'Nghịch / Chờm',
        normal: 'Thuận Dốc',
      },
      faultLength: 'Chiều Dài Đứt Gãy (L)',
      faultWidth: 'Bề Rộng Đứt Gãy (W)',
      averageSlip: 'Độ Trượt Trung Bình (D)',
      focalDepth: 'Độ Sâu Chấn Tiêu (h)',
      epicentralDistance: 'Khoảng Cách Trạm (R)',
      vs30Soil: 'Vận Tốc Sóng Đất Vs30',
      detectionLatency: 'Độ Trễ Phát Hiện EEW',
      stories: 'Số Tầng Công Trình',
      isolatorPeriod: 'Chu Kỳ Gối LRB (Tb)',
      isolatorDamping: 'Độ Cản Gối LRB',
      seismicMoment: 'Mô-men Địa Chấn M0',
      radiatedEnergy: 'Năng Lượng Bức Xạ Es',
      stressDrop: 'Độ Giảm Ứng Suất Brune',
      soilClass: 'Phân Loại Đất NEHRP',
    },
    eew: {
      seismogramTitle: 'Gia Tốc Đồ 3 Thành Phần Băng Rộng (Z / N / E)',
      seismogramSubtitle: 'Sóng P phương đứng kích hoạt cảnh báo EEW trước khi sóng cắt ngang S phá hủy tới nơi',
      channelZ: 'BHZ Phương Đứng',
      channelN: 'BHN Bắc-Nam',
      channelE: 'BHE Đông-Tây',
      pArrival: 'Sóng P Tới',
      sArrival: 'Sóng S Khởi Phát',
      warningWindow: 'Cửa Sổ Cảnh Báo EEW',
      attenuationTitle: 'Suy Hao PGA Theo GMPE & Cường Độ MMI (5-200 km)',
      attenuationSubtitle: 'Khuếch đại nền đất trầm tích Vs30 so với nền đá chuẩn NEHRP B/C (760 m/s)',
      soilPgaCurve: 'PGA Nền Đất (Vs30)',
      rockPgaCurve: 'PGA Nền Đá (760 m/s)',
      mmiCurve: 'Cường Độ MMI',
      stationMarker: 'Trạm Quan Trắc',
      distanceAxis: 'Khoảng Cách Chấn Tâm (km)',
      pgaAxis: 'PGA (g)',
      mmiAxis: 'MMI (I-X)',
      kinematicsTitle: 'Động Học Thời Điểm Sóng Tới',
      hypocentralDist: 'Khoảng Cách Chấn Tiêu',
      spInterval: 'Khoảng Cách S-P Thuần',
      netLeadTime: 'Thời Gian Hành Động',
      blindZoneRadius: 'Bán Kính Vùng Mù',
      surfaceWaveArrival: 'Sóng Mặt Tới Trạm',
      alertTierLabel: 'Cấp Độ Cảnh Báo',
      alertTiers: {
        CRITICAL_SHUTDOWN: 'NGẮT KHẨN CẤP',
        STRONG_WARNING: 'CẢNH BÁO MẠNH',
        ADVISORY: 'KHUYẾN CÁO',
        MONITORING: 'GIÁM SÁT',
      },
      mitigationTitle: 'Ma Trận Tự Động Bảo Vệ Hạ Tầng Công Nghiệp',
      mitigationSubtitle: 'Trạng thái kích hoạt tính từ biên độ thời gian S-P trừ độ trễ hệ thống cảm biến',
      colSystem: 'Hạ Tầng Được Bảo Vệ',
      colRequiredLead: 'Thời Gian Cần',
      colMargin: 'Biên Độ Dư',
      colStatus: 'Trạng Thái',
      statusTriggered: 'ĐÃ KÍCH HOẠT',
      statusBlindZone: 'VÙNG MÙ EEW',
      statusStandby: 'CHẾ ĐỘ CHỜ',
      systems: {
        grid_substation: 'Cắt Máy Cắt Trạm Biến Áp Lưới Điện',
        fab_lithography: 'Thu Đầu Quang Khắc Nhà Máy Bán Dẫn',
        gas_pipeline: 'Khóa Van Khí Đốt & Hóa Chất Chính',
        hsr_braking: 'Phanh Khẩn Cấp Tàu Cao Tốc',
        hospital_elevators: 'Đưa Thang Máy & Phòng Mổ Về An Toàn',
      },
    },
    isolation: {
      headerTitle: 'Động Lực Học Kết Cấu MDOF: Móng Ngàm Cứng vs Cách Chấn Gối Cao Su Lõi Chì',
      headerSubtitle: 'Kéo dài chu kỳ dao động riêng và cản trễ 20% tách kết cấu khỏi vùng cộng hưởng phá hoại',
      fixedBaseCard: 'Khung Móng Ngàm Cứng Truyền Thống',
      baseIsolatedCard: 'Bản Sao Cách Chấn Đáy LRB',
      periodLabel: 'Chu Kỳ Cơ Bản',
      baseShearLabel: 'Lực Cắt Đáy Thiết Kế',
      peakDriftLabel: 'Độ Lệch Tầng Cực Đại',
      roofAccelLabel: 'Gia Tốc Sàn Mái',
      damageStateLabel: 'Cấp Độ Hư Hại FEMA 356',
      bearingDispLabel: 'Hành Trình Gối LRB',
      moatClearanceLabel: 'Khe Hở Hào Cách Chấn',
      periodShiftLabel: 'Tỷ Số Kéo Dài Chu Kỳ',
      driftChartTitle: 'Biểu Đồ Chuyển Vị Lệch Tầng Theo Ngưỡng ASCE 7',
      driftChartSubtitle: 'Tỷ số lệch tầng cực đại (%) theo chiều cao công trình',
      spectrumTitle: 'Phổ Phản Ứng Gia Tốc Đàn Hồi Có Cản Sa(T)',
      spectrumSubtitle: 'Dịch chuyển chu kỳ công trình rời khỏi cao nguyên cộng hưởng giảm mạnh lực địa chấn',
      limitIO: 'Vận Hành Ngay 0.7%',
      limitLS: 'An Toàn Sinh Mạng 2.0%',
      tuningTitle: 'Hiệu Chỉnh Thông Số Gối Cách Chấn',
      tableTitle: 'Bảng Dữ Liệu Động Lực Học Từng Tầng',
      colStory: 'Tầng',
      colElev: 'Cao Độ (m)',
      colFixedDisp: 'Chuyển Vị Cứng (cm)',
      colIsoDisp: 'Chuyển Vị LRB (cm)',
      colFixedDrift: 'Lệch Tầng Cứng (%)',
      colIsoDrift: 'Lệch Tầng LRB (%)',
      colFixedAccel: 'Gia Tốc Cứng (g)',
      colIsoAccel: 'Gia Tốc LRB (g)',
      damageStates: {
        OPERATIONAL: 'HOẠT ĐỘNG BÌNH THƯỜNG',
        IMMEDIATE_OCCUPANCY: 'SỬ DỤNG NGAY LẬP TỨC',
        LIFE_SAFETY: 'AN TOÀN SINH MẠNG',
        COLLAPSE_PREVENTION: 'NGĂN NGỪA SỤP ĐỔ',
        STRUCTURAL_FAILURE: 'PHÁ HOẠI KẾT CẤU',
      },
    },
    exportTab: {
      title: 'Xuất Dữ Liệu QuakeML 1.2 XML & GeoJSON ShakeMap Chuẩn RFC 7946',
      subtitle: 'Bản tin địa chấn xác định kèm mã băm kiểm chứng toàn vẹn SHA-256',
      eventId: 'Mã Định Danh Sự Kiện',
      sha256: 'Mã Băm SHA-256',
      quakemlTitle: 'Bản Tin Sự Kiện QuakeML 1.2 XML',
      geojsonTitle: 'Tập Đối Tượng GeoJSON ShakeMap',
      copyXml: 'Sao Chép XML',
      downloadXml: 'Tải .xml',
      copyGeojson: 'Sao Chép GeoJSON',
      downloadGeojson: 'Tải .geojson',
      copied: 'Đã Sao Chép',
      contoursTitle: 'Tổng Hợp Vòng Đẳng Chấn ShakeMap',
      colRadius: 'Bán Kính (km)',
      colPga: 'PGA Nền (g)',
      colPgv: 'PGV (cm/s)',
      colMmi: 'Thang MMI',
      colEew: 'S-P Thuần (s)',
      apiTitle: 'Giao Tiếp REST FastAPI Microservice',
      apiSubtitle: 'Tương đương toán học 1:1 tại http://127.0.0.1:8059 (Python 3.12 + Pydantic v2)',
    },
    shakingLabels: {
      'Not Felt': 'Không Cảm Nhận',
      Weak: 'Yếu',
      Light: 'Nhẹ',
      Moderate: 'Trung Bình',
      Strong: 'Mạnh',
      'Very Strong': 'Rất Mạnh',
      Severe: 'Nghiêm Trọng',
      Violent: 'Dữ Dội',
      Extreme: 'Cực Đoan',
    },
    shortcuts: {
      buttonLabel: 'Phím Tắt',
      title: 'Phím Tắt Đài Quan Trắc',
      tabs: 'Chuyển đổi 4 phân hệ quan trắc',
      playPause: 'Chạy / Tạm dừng sóng địa chấn 3D',
      resetCam: 'Đặt lại góc nhìn bồn địa 3D mượt',
      toggleLang: 'Chuyển đổi ngôn ngữ EN / VI',
      toggleHelp: 'Bật / Tắt bảng phím tắt',
      closeHint: 'Nhấn Esc để đóng',
    },
    footerNote:
      'QuakeSeismic v3.0 Digital Twin — Công Thức Hanks-Kanamori Mw, GMPE Vs30, Cảnh Báo Sớm EEW & Mô Hình Cách Chấn LRB (Đồng Bộ 1:1 FastAPI / TypeScript)',
  },
};
