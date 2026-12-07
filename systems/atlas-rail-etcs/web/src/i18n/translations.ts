import type { Locale } from '../engine/types';

export interface TranslationDictionary {
  appTitle: string;
  appSubtitle: string;
  rbcBadge: string;
  baselineTag: string;
  corridorName: string;
  apiDeterministic: string;
  apiLive: string;
  drawerTabs: {
    braking: string;
    regen: string;
    timetable: string;
    export: string;
  };
  tools: {
    inspect: string;
    ebi: string;
    frost: string;
    tsr: string;
  };
  kpi: {
    headwayThroughput: string;
    movingBlockBoost: string;
    serviceBrakingDist: string;
    dailyRegenMwh: string;
    delayReduction: string;
    catenaryVoltage: string;
    trainsPerHourUnit: string;
    vsLevel2: string;
  };
  controls: {
    title: string;
    rollingStock: string;
    signalingMode: string;
    level3Short: string;
    level2Short: string;
    abSplitShort: string;
    clickToolLabel: string;
    cruiseSpeed: string;
    gradient: string;
    adhesion: string;
    adhesionDry: string;
    adhesionWet: string;
    adhesionFrost: string;
    serviceDecel: string;
    fixedBlockLen: string;
    gridReceptivity: string;
    primaryDelay: string;
    disruptionStation: string;
    resetDefaults: string;
    toggleRail: string;
    openLab: string;
    closeLab: string;
    docsButton: string;
    docsTitle: string;
  };
  scene3d: {
    heading: string;
    fallbackNotice: string;
    camViaduct: string;
    camCab: string;
    camPortal: string;
    camGorge: string;
    lightDawn: string;
    lightNoon: string;
    lightDusk: string;
    lightNight: string;
    btnNoon: string;
    btnDusk: string;
    btnNight: string;
    overlayAb: string;
    overlayContours: string;
    overlayRegen: string;
    modeL3: string;
    modeL2: string;
    modeAbSplit: string;
    hudSpacing: string;
    clickHintPrefix: string;
    clearIncident: string;
    btnPause: string;
    btnPlay: string;
    btnResetCam: string;
  };
  activity: {
    ariaLabel: string;
    cruise: string;
    baliseHandover: string;
    autoBrake: string;
    clearBlock: string;
    autoCycle: string;
  };
  tour: {
    button: string;
    activePrefix: string;
    stopLabel: string;
    nextLabel: string;
    ariaLabel: string;
    stops: {
      viaductBullet: string;
      signalGantry: string;
      dronePortal: string;
      corridorPanorama: string;
    };
  };
  audio: {
    soundOff: string;
    soundOn: string;
    ariaLabel: string;
  };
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
  braking: {
    heading: string;
    subtitle: string;
    chartTitle: string;
    xAxis: string;
    yAxis: string;
    curvePermitted: string;
    curveWarning: string;
    curveSbi: string;
    curveEbi: string;
    curveFixedBlock: string;
    davisTitle: string;
    rollingTerm: string;
    mechanicalTerm: string;
    aeroTerm: string;
    gradientTerm: string;
    totalResistance: string;
    tractionPower: string;
    powerUtil: string;
    spacingCompareTitle: string;
    l2Spacing: string;
    l3Spacing: string;
    spacingSaved: string;
    effServiceDecel: string;
    effEmergencyDecel: string;
  };
  regen: {
    heading: string;
    subtitle: string;
    headwayChartTitle: string;
    l2HeadwayLabel: string;
    l3HeadwayLabel: string;
    energyFlowTitle: string;
    kineticPerStop: string;
    dragLossPerStop: string;
    gradePotential: string;
    recoveredPerStop: string;
    peakRegenPower: string;
    catenaryVoltage: string;
    dailyRecovery: string;
    annualRecovery: string;
    co2Avoided: string;
    netTripSavings: string;
    en50163Status: string;
    fleetTitle: string;
    colFleet: string;
    colSpeed: string;
    colBrake: string;
    colL3Tph: string;
    colRegen: string;
  };
  timetable: {
    heading: string;
    subtitle: string;
    mareyTitle: string;
    legendScheduled: string;
    legendL2Delayed: string;
    legendL3Recovered: string;
    knockOnL2: string;
    knockOnL3: string;
    slaL2: string;
    slaL3: string;
    recoveryStation: string;
  };
  exportLab: {
    heading: string;
    subtitle: string;
    tabXml: string;
    tabJson: string;
    tabGeoJson: string;
    copyBtn: string;
    copied: string;
    copyReplayUrl: string;
    replayCopied: string;
    downloadBtn: string;
    printPdf: string;
    checksumLabel: string;
    maTableTitle: string;
    colTrain: string;
    colPos: string;
    colSpeed: string;
    colEoa: string;
    colRegen: string;
    colStatus: string;
    auditBanner: string;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationDictionary> = {
  en: {
    appTitle: 'ATLAS RAIL ETCS',
    appSubtitle: 'Gotthard-Alpine Level-3 Moving-Block & 25 kV Traction Twin',
    rbcBadge: 'RBC-SBB-GOT-01',
    baselineTag: 'UNISIG B3 R2',
    corridorName: 'ZUE - LUG 180 km',
    apiDeterministic: 'DETERMINISTIC TWIN',
    apiLive: 'LIVE API',
    drawerTabs: {
      braking: 'Braking',
      regen: 'Regen',
      timetable: 'Marey',
      export: 'Export',
    },
    tools: {
      inspect: 'Inspect',
      ebi: 'EBI Trip',
      frost: 'Frost',
      tsr: 'TSR 120',
    },
    kpi: {
      headwayThroughput: 'Capacity',
      movingBlockBoost: 'L3 Boost',
      serviceBrakingDist: 'Service Brake',
      dailyRegenMwh: '25 kV Regen',
      delayReduction: 'Delay Cut',
      catenaryVoltage: '25 kV Bus',
      trainsPerHourUnit: 'tr/h',
      vsLevel2: 'vs L2',
    },
    controls: {
      title: 'SBB Dispatch Controls',
      rollingStock: 'Rolling Stock EMU',
      signalingMode: 'ETCS Signaling',
      level3Short: 'ETCS L3',
      level2Short: 'ETCS L2',
      abSplitShort: 'A/B Split',
      clickToolLabel: '3D Track Click Action',
      cruiseSpeed: 'Line Cruise Speed',
      gradient: 'Alpine Gradient',
      adhesion: 'Rail Adhesion (mu)',
      adhesionDry: 'Dry 1.00',
      adhesionWet: 'Wet 0.88',
      adhesionFrost: 'Frost 0.78',
      serviceDecel: 'Service Decel.',
      fixedBlockLen: 'L2 Block Length',
      gridReceptivity: '25 kV Receptivity',
      primaryDelay: 'Primary Delay',
      disruptionStation: 'Incident Station',
      resetDefaults: 'Reset SBB Baseline',
      toggleRail: 'Controls',
      openLab: 'Lab',
      closeLab: 'Close',
      docsButton: 'Docs',
      docsTitle: 'Project Documentation & Tech Architecture',
    },
    scene3d: {
      heading: 'Swiss Gotthard-Alpine High-Speed ETCS Twin-Track Viaduct',
      fallbackNotice: 'WebGL context unavailable — deterministic telemetry active.',
      camViaduct: 'Viaduct',
      camCab: 'Cab DMI',
      camPortal: 'Portal',
      camGorge: 'Gorge',
      lightDawn: 'DAWN',
      lightNoon: 'ALPINE NOON',
      lightDusk: 'ALPENGLOW',
      lightNight: 'ALPINE NIGHT',
      btnNoon: 'Noon',
      btnDusk: 'Dusk',
      btnNight: 'Night',
      overlayAb: 'A/B L3|L2',
      overlayContours: 'Contours',
      overlayRegen: '25kV Wave',
      modeL3: 'ETCS L3 MOVING',
      modeL2: 'ETCS L2 FIXED',
      modeAbSplit: 'A/B SPLIT L3 vs L2',
      hudSpacing: 'Spacing',
      clickHintPrefix: 'Click 3D Train/Viaduct:',
      clearIncident: 'Clear',
      btnPause: 'Pause',
      btnPlay: 'Play',
      btnResetCam: 'Reset',
    },
    activity: {
      ariaLabel: 'ETCS Living World Choreography',
      cruise: '01 Cruise 300',
      baliseHandover: '02 Balise Handover',
      autoBrake: '03 Auto Brake',
      clearBlock: '04 Clear Block',
      autoCycle: 'Auto',
    },
    tour: {
      button: 'Tour',
      activePrefix: 'Tour',
      stopLabel: 'Stop',
      nextLabel: 'Next',
      ariaLabel: '4-Stop Guided Cinematic Camera Tour',
      stops: {
        viaductBullet: 'Gotthard Viaduct & Frecciarossa Bullet Train',
        signalGantry: 'SBB RBC Signal Gantry & Eurobalise Transponder',
        dronePortal: 'Alpine Catenary Heli-Drone & Tunnel Portal',
        corridorPanorama: 'Full Swiss Corridor Panorama',
      },
    },
    audio: {
      soundOff: 'Sound: OFF',
      soundOn: 'Sound: ON',
      ariaLabel: 'Toggle procedural 25 kV rail traction and ETCS cab foley audio',
    },
    shortcuts: {
      buttonLabel: 'Keys',
      title: 'Dispatch Keyboard Shortcuts',
      tabs: 'Open Braking / Regen / Marey / Export lab',
      playPause: 'Play / Pause high-speed consists',
      resetCam: 'Reset 3D Alpine camera view',
      toggleLang: 'Switch EN / VI locale',
      toggleHelp: 'Toggle shortcut legend',
      closeHint: 'Press Esc to close',
    },
    braking: {
      heading: 'UNISIG SUBSET-026 Braking Curves',
      subtitle: 'Permitted, Warning, SBI & EBI supervision vs L2 fixed blocks',
      chartTitle: 'Speed Profile (km/h vs Distance to EOA m)',
      xAxis: 'Distance to EOA (m)',
      yAxis: 'Speed (km/h)',
      curvePermitted: 'Permitted (P)',
      curveWarning: 'Warning (W)',
      curveSbi: 'SBI',
      curveEbi: 'EBI',
      curveFixedBlock: 'L2 Stepped',
      davisTitle: 'Davis Aerodynamic & Gradient Force',
      rollingTerm: 'Rolling (A)',
      mechanicalTerm: 'Mechanical (B*v)',
      aeroTerm: 'Aerodynamic (C*v^2)',
      gradientTerm: 'Grade (m*g*sin)',
      totalResistance: 'Total Drag',
      tractionPower: 'Traction Power',
      powerUtil: 'Converter Load',
      spacingCompareTitle: 'Safe Separation Envelope',
      l2Spacing: 'L2 Fixed Block',
      l3Spacing: 'L3 Moving Block',
      spacingSaved: 'Track Saved',
      effServiceDecel: 'Eff. Service Decel',
      effEmergencyDecel: 'Eff. EBI Decel',
    },
    regen: {
      heading: '25 kV Regen Grid & UIC 406 Headway',
      subtitle: 'Closed-form kinetic recovery & EN 50163 27.5 kV ceiling',
      headwayChartTitle: 'Corridor Capacity Sweep: L3 vs L2 (tr/h)',
      l2HeadwayLabel: 'L2 Fixed',
      l3HeadwayLabel: 'L3 Moving',
      energyFlowTitle: 'Single-Stop & Corridor Energy Balance',
      kineticPerStop: 'Kinetic / Stop',
      dragLossPerStop: 'Davis Loss',
      gradePotential: 'Grade Potential',
      recoveredPerStop: 'Grid Return',
      peakRegenPower: 'Peak Feedback',
      catenaryVoltage: '25 kV Bus',
      dailyRecovery: 'Daily MWh',
      annualRecovery: 'Annual GWh',
      co2Avoided: 'CO2 Saved',
      netTripSavings: 'Net Offset',
      en50163Status: 'EN 50163 <= 27.5 kV',
      fleetTitle: '4-EMU European Fleet Benchmark',
      colFleet: 'Trainset',
      colSpeed: 'km/h',
      colBrake: 'SB (m)',
      colL3Tph: 'L3 tr/h',
      colRegen: 'MWh/d',
    },
    timetable: {
      heading: 'Marey Delay Recovery Diagram',
      subtitle: '8-train Gotthard cascade mitigation under SBB 3-min SLA',
      mareyTitle: 'Time-Distance Stringline (ZUE -> LUG 180 km)',
      legendScheduled: 'Scheduled',
      legendL2Delayed: 'L2 Knock-On',
      legendL3Recovered: 'L3 Recovered',
      knockOnL2: 'L2 Knock-On',
      knockOnL3: 'L3 Knock-On',
      slaL2: 'SBB SLA (L2)',
      slaL3: 'SBB SLA (L3)',
      recoveryStation: 'Recovery Pt',
    },
    exportLab: {
      heading: 'RailML 3.2, GeoJSON & SBB Audit',
      subtitle: 'Packet 15 Movement Authorities & cross-runtime SHA-256 parity',
      tabXml: 'RailML XML',
      tabJson: 'Packet 15',
      tabGeoJson: 'GeoJSON',
      copyBtn: 'Copy',
      copied: 'Copied',
      copyReplayUrl: 'Copy ?replay= Proof',
      replayCopied: 'Replay URL Copied',
      downloadBtn: 'Download',
      printPdf: 'A4 Audit PDF',
      checksumLabel: 'SHA-256',
      maTableTitle: 'Active RBC Movement Authorities',
      colTrain: 'Train',
      colPos: 'km',
      colSpeed: 'Speed',
      colEoa: 'EOA',
      colRegen: 'Regen',
      colStatus: 'Mode',
      auditBanner: 'SBB Gotthard-Alpine ETCS Level-3 Official Dispatch Audit',
    },
  },
  vi: {
    appTitle: 'ATLAS RAIL ETCS',
    appSubtitle: 'Hành Lang Cao Tốc Gotthard-Alpine ETCS L3 & Lưới 25 kV',
    rbcBadge: 'RBC-SBB-GOT-01',
    baselineTag: 'UNISIG B3 R2',
    corridorName: 'ZUE - LUG 180 km',
    apiDeterministic: 'MÔ HÌNH TẤT ĐỊNH',
    apiLive: 'API TRỰC TIẾP',
    drawerTabs: {
      braking: 'Phanh',
      regen: 'Tái Sinh',
      timetable: 'Biểu Đồ',
      export: 'Xuất',
    },
    tools: {
      inspect: 'Xem',
      ebi: 'Phanh EBI',
      frost: 'Băng',
      tsr: 'TSR 120',
    },
    kpi: {
      headwayThroughput: 'Năng Lực',
      movingBlockBoost: 'Tăng L3',
      serviceBrakingDist: 'Phanh DV',
      dailyRegenMwh: 'Tái Sinh',
      delayReduction: 'Giảm Trễ',
      catenaryVoltage: 'Lưới 25kV',
      trainsPerHourUnit: 'tàu/g',
      vsLevel2: 'so L2',
    },
    controls: {
      title: 'Điều Độ SBB Gotthard',
      rollingStock: 'Đoàn Tàu EMU',
      signalingMode: 'Tín Hiệu ETCS',
      level3Short: 'ETCS L3',
      level2Short: 'ETCS L2',
      abSplitShort: 'So A/B',
      clickToolLabel: 'Tác Vụ Click 3D',
      cruiseSpeed: 'Tốc Độ Hành Trình',
      gradient: 'Độ Dốc Alpine',
      adhesion: 'Độ Bám Ray (mu)',
      adhesionDry: 'Khô 1.00',
      adhesionWet: 'Ướt 0.88',
      adhesionFrost: 'Băng 0.78',
      serviceDecel: 'Giảm Tốc DV',
      fixedBlockLen: 'Khối Cố Định L2',
      gridReceptivity: 'Tiếp Nhận 25 kV',
      primaryDelay: 'Trễ Sự Cố Đầu',
      disruptionStation: 'Ga Phát Sinh Sự Cố',
      resetDefaults: 'Khôi Phục Chuẩn SBB',
      toggleRail: 'Tham Số',
      openLab: 'Phân Tích',
      closeLab: 'Đóng',
      docsButton: 'Tài Liệu',
      docsTitle: 'Tài Liệu Dự Án & Kiến Trúc Kỹ Thuật',
    },
    scene3d: {
      heading: 'Cầu Cạn Đôi Cao Tốc Gotthard-Alpine 3D',
      fallbackNotice: 'WebGL không khả dụng — chế độ tất định vẫn hoạt động.',
      camViaduct: 'Cầu Cạn',
      camCab: 'Buồng Lái',
      camPortal: 'Cửa Hầm',
      camGorge: 'Toàn Cảnh',
      lightDawn: 'BÌNH MINH',
      lightNoon: 'TRƯA ALPINE',
      lightDusk: 'HOÀNG HÔN',
      lightNight: 'ĐÊM ALPINE',
      btnNoon: 'Trưa',
      btnDusk: 'Chiều',
      btnNight: 'Đêm',
      overlayAb: 'L3 | L2',
      overlayContours: 'Đường Mức',
      overlayRegen: 'Sóng 25kV',
      modeL3: 'ETCS L3 DI ĐỘNG',
      modeL2: 'ETCS L2 CỐ ĐỊNH',
      modeAbSplit: 'SO SÁNH L3 vs L2',
      hudSpacing: 'Giãn Cách',
      clickHintPrefix: 'Click Tàu/Cầu 3D:',
      clearIncident: 'Xóa',
      btnPause: 'Dừng',
      btnPlay: 'Chạy',
      btnResetCam: 'Đặt Lại',
    },
    activity: {
      ariaLabel: 'Kịch Bản Hoạt Động ETCS 3D',
      cruise: '01 Hành Trình 300 km/h',
      baliseHandover: '02 Chuyển Giao Eurobalise',
      autoBrake: '03 Phanh Khẩn Cấp ETCS-3',
      clearBlock: '04 Mở Luồng An Toàn',
      autoCycle: 'Tự Động',
    },
    tour: {
      button: 'Tham Quan',
      activePrefix: 'Tour',
      stopLabel: 'Dừng',
      nextLabel: 'Tiếp',
      ariaLabel: 'Hành trình góc quay 4 điểm tự động quanh tuyến Gotthard',
      stops: {
        viaductBullet: 'Cầu Cạn Gotthard & Tàu Cao Tốc Frecciarossa',
        signalGantry: 'Giàn Tín Hiệu SBB RBC & Bộ Phát Đáp Eurobalise',
        dronePortal: 'Flycam Kiểm Tra Lưới 25 kV & Cửa Hầm Gotthard',
        corridorPanorama: 'Toàn Cảnh Hành Lang Cao Tốc Thụy Sĩ',
      },
    },
    audio: {
      soundOff: 'Âm: TẮT',
      soundOn: 'Âm: BẬT',
      ariaLabel: 'Bật hoặc tắt âm thanh mô phỏng lưới 25 kV và còi ETCS',
    },
    shortcuts: {
      buttonLabel: 'Phím',
      title: 'Phím Tắt Điều Độ',
      tabs: 'Mở thẻ Phanh / Tái Sinh / Biểu Đồ / Xuất',
      playPause: 'Chạy / Tạm dừng đoàn tàu 3D',
      resetCam: 'Đặt lại góc máy hành lang 3D',
      toggleLang: 'Đổi ngôn ngữ EN / VI',
      toggleHelp: 'Bật / Tắt bảng phím tắt',
      closeHint: 'Nhấn Esc để đóng',
    },
    braking: {
      heading: 'Đường Cong Phanh UNISIG',
      subtitle: 'Giám sát Permitted, Warning, SBI & EBI so khối L2',
      chartTitle: 'Hồ Sơ Tốc Độ (km/h theo Khoảng Cách EOA m)',
      xAxis: 'Khoảng Cách EOA (m)',
      yAxis: 'Tốc Độ (km/h)',
      curvePermitted: 'Cho Phép (P)',
      curveWarning: 'Cảnh Báo (W)',
      curveSbi: 'SBI',
      curveEbi: 'EBI',
      curveFixedBlock: 'Bậc L2',
      davisTitle: 'Lực Cản Davis & Độ Dốc',
      rollingTerm: 'Lực Lăn (A)',
      mechanicalTerm: 'Cơ Khí (B*v)',
      aeroTerm: 'Khí Động (C*v^2)',
      gradientTerm: 'Trọng Lực Dốc',
      totalResistance: 'Tổng Cản',
      tractionPower: 'Công Suất',
      powerUtil: 'Tải Biến Tần',
      spacingCompareTitle: 'So Sánh Giãn Cách An Toàn',
      l2Spacing: 'Khối Cố Định L2',
      l3Spacing: 'Khối Di Động L3',
      spacingSaved: 'Tiết Kiệm Tuyến',
      effServiceDecel: 'Giảm Tốc DV',
      effEmergencyDecel: 'Giảm Tốc EBI',
    },
    regen: {
      heading: 'Lưới Tái Sinh 25 kV & UIC 406',
      subtitle: 'Thu hồi động năng phanh & giới hạn EN 50163 27.5 kV',
      headwayChartTitle: 'Năng Lực Hành Lang: L3 vs L2 (tàu/giờ)',
      l2HeadwayLabel: 'L2 Cố Định',
      l3HeadwayLabel: 'L3 Di Động',
      energyFlowTitle: 'Cân Bằng Điện Năng Hành Lang',
      kineticPerStop: 'Động Năng / Lần',
      dragLossPerStop: 'Tổn Hao Davis',
      gradePotential: 'Thế Năng Dốc',
      recoveredPerStop: 'Thu Hồi Lưới',
      peakRegenPower: 'Đỉnh Phát Ngược',
      catenaryVoltage: 'Áp 25 kV',
      dailyRecovery: 'Ngày MWh',
      annualRecovery: 'Năm GWh',
      co2Avoided: 'Giảm CO2',
      netTripSavings: 'Tiết Kiệm',
      en50163Status: 'EN 50163 <= 27.5 kV',
      fleetTitle: 'So Sánh 4 Đội Tàu Cao Tốc',
      colFleet: 'Đoàn Tàu',
      colSpeed: 'km/h',
      colBrake: 'Phanh',
      colL3Tph: 'L3 t/g',
      colRegen: 'MWh/n',
    },
    timetable: {
      heading: 'Biểu Đồ Marey Phục Hồi Trễ',
      subtitle: 'Cắt giảm trễ lan truyền theo chuẩn SBB <= 3 phút',
      mareyTitle: 'Đồ Thị Thời Gian - Cự Ly (ZUE -> LUG 180 km)',
      legendScheduled: 'Lịch Chuẩn',
      legendL2Delayed: 'Trễ L2',
      legendL3Recovered: 'Phục Hồi L3',
      knockOnL2: 'Trễ L2',
      knockOnL3: 'Trễ L3',
      slaL2: 'SLA SBB (L2)',
      slaL3: 'SLA SBB (L3)',
      recoveryStation: 'Ga Hồi Phục',
    },
    exportLab: {
      heading: 'RailML 3.2, GeoJSON & Báo Cáo',
      subtitle: 'Gói quyền chạy Packet 15 & mã kiểm toán SHA-256',
      tabXml: 'RailML XML',
      tabJson: 'Packet 15',
      tabGeoJson: 'GeoJSON',
      copyBtn: 'Chép',
      copied: 'Đã Chép',
      copyReplayUrl: 'Chép ?replay= SHA-256',
      replayCopied: 'Đã Chép Replay',
      downloadBtn: 'Tải Về',
      printPdf: 'In PDF A4',
      checksumLabel: 'SHA-256',
      maTableTitle: 'Quyền Chạy Tàu RBC Hiện Hành',
      colTrain: 'Mác Tàu',
      colPos: 'km',
      colSpeed: 'Tốc Độ',
      colEoa: 'EOA',
      colRegen: 'Tái Sinh',
      colStatus: 'Trạng Thái',
      auditBanner: 'Báo Cáo Kiểm Toán Điều Độ SBB Gotthard-Alpine ETCS L3',
    },
  },
};
