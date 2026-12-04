import type { Locale } from '../engine/types';

export interface TranslationDictionary {
  appTitle: string;
  appSubtitle: string;
  rbcBadge: string;
  baselineTag: string;
  corridorName: string;
  tabs: {
    corridor: string;
    braking: string;
    regen: string;
    timetable: string;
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
    level3Moving: string;
    level2Fixed: string;
    cruiseSpeed: string;
    gradient: string;
    adhesion: string;
    adhesionDry: string;
    adhesionWet: string;
    adhesionFrost: string;
    serviceDecel: string;
    emergencyDecel: string;
    fixedBlockLen: string;
    regenPulse: string;
    regenActive: string;
    regenStandby: string;
    gridReceptivity: string;
    dailyTrains: string;
    primaryDelay: string;
    scheduledHeadway: string;
    disruptedTrain: string;
    disruptionStation: string;
    resetDefaults: string;
  };
  scene3d: {
    heading: string;
    subtitle: string;
    camCorridor: string;
    camCab: string;
    camTopdown: string;
    legendMovingBlock: string;
    legendBrakingEnvelope: string;
    legendRegenPulse: string;
    legendFixedBlock: string;
    fallbackNotice: string;
    liveTelemetry: string;
    activeTrains: string;
    spacingLabel: string;
    davisDragLabel: string;
    tractionPowerLabel: string;
    btnPause: string;
    btnPlay: string;
    btnResetCam: string;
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
    recoveryEfficiency: string;
    peakRegenPower: string;
    catenaryVoltage: string;
    dailyRecovery: string;
    annualRecovery: string;
    co2Avoided: string;
    netTripSavings: string;
    en50163Status: string;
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
    exportHeading: string;
    copyJson: string;
    copied: string;
    downloadJson: string;
    checksumLabel: string;
    maTableTitle: string;
    colTrain: string;
    colNid: string;
    colPos: string;
    colSpeed: string;
    colEoa: string;
    colRegen: string;
    colStatus: string;
  };
  footer: {
    specNote: string;
    parityNote: string;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationDictionary> = {
  en: {
    appTitle: 'ATLAS RAIL ETCS',
    appSubtitle: 'Level-3 Moving-Block 3D Corridor, Regenerative Traction & Timetable Dispatch Twin',
    rbcBadge: 'RBC-SBB-GOT-01 ONLINE',
    baselineTag: 'UNISIG SUBSET-026 B3 R2',
    corridorName: 'Gotthard-Alpine High-Speed Corridor (ZUE - LUG 180 km)',
    tabs: {
      corridor: '01 3D Rail Corridor',
      braking: '02 ETCS Braking Curves',
      regen: '03 Regen Grid & Headway',
      timetable: '04 Timetable & RailML Export',
    },
    kpi: {
      headwayThroughput: 'Corridor Capacity',
      movingBlockBoost: 'L3 Moving-Block Boost',
      serviceBrakingDist: 'Service Braking Dist.',
      dailyRegenMwh: '25 kV Regen Recovery',
      delayReduction: 'Knock-On Delay Cut',
      catenaryVoltage: '25 kV Catenary Bus',
      trainsPerHourUnit: 'tr/h',
      vsLevel2: 'vs L2 Fixed-Block',
    },
    controls: {
      title: 'Corridor Dispatch Parameters',
      rollingStock: 'Rolling Stock EMU',
      signalingMode: 'ETCS Signaling Level',
      level3Moving: 'ETCS L3 Moving-Block',
      level2Fixed: 'ETCS L2 Fixed-Block',
      cruiseSpeed: 'Line Cruise Speed',
      gradient: 'Track Gradient',
      adhesion: 'Wheel-Rail Adhesion',
      adhesionDry: 'Dry (mu 1.00)',
      adhesionWet: 'Wet (mu 0.88)',
      adhesionFrost: 'Frost (mu 0.78)',
      serviceDecel: 'Service Deceleration',
      emergencyDecel: 'Emergency Deceleration',
      fixedBlockLen: 'Legacy L2 Block Length',
      regenPulse: '25 kV Regen Braking Pulse',
      regenActive: 'Regen Feed Active',
      regenStandby: 'Cruise Traction Only',
      gridReceptivity: '25 kV Grid Receptivity',
      dailyTrains: 'Daily Corridor Services',
      primaryDelay: 'Injected Primary Delay',
      scheduledHeadway: 'Timetable Interval',
      disruptedTrain: 'Disrupted Service',
      disruptionStation: 'Incident Station',
      resetDefaults: 'Reset SBB Baseline',
    },
    scene3d: {
      heading: 'Live Twin-Track High-Speed Viaduct (300 km/h)',
      subtitle: 'Interactive Three.js corridor with dynamic Moving-Block safety envelopes and 25 kV regenerative catenary pulses',
      camCorridor: 'CORRIDOR',
      camCab: 'CAB VIEW',
      camTopdown: 'TOP-DOWN',
      legendMovingBlock: 'L3 Moving-Block Authority (Safe)',
      legendBrakingEnvelope: 'Braking Approach Envelope (Amber)',
      legendRegenPulse: '25 kV Catenary Regen Pulse',
      legendFixedBlock: 'L2 Fixed-Block Section Boundary',
      fallbackNotice: 'Architectural Swiss 2D corridor schematic active (WebGL fallback)',
      liveTelemetry: 'Live Corridor Telemetry',
      activeTrains: 'Active High-Speed Consists',
      spacingLabel: 'Safe Inter-Train Spacing',
      davisDragLabel: 'Total Davis Resistance',
      tractionPowerLabel: 'Steady Cruise Power',
      btnPause: 'Pause',
      btnPlay: 'Play',
      btnResetCam: 'Reset Cam',
    },
    shortcuts: {
      buttonLabel: 'Shortcuts',
      title: 'Studio Keyboard Shortcuts',
      tabs: 'Switch dispatch tabs',
      playPause: 'Play / Pause corridor trains',
      resetCam: 'Reset 3D corridor camera',
      toggleLang: 'Toggle EN / VI language',
      toggleHelp: 'Toggle shortcut legend',
      closeHint: 'Press Esc to close',
    },
    braking: {
      heading: 'ETCS Safe Braking Supervision & Davis Traction Physics',
      subtitle: 'UNISIG SUBSET-026 Permitted, Warning, SBI & EBI curves versus Distance-to-EOA and quantized L2 fixed blocks',
      chartTitle: 'Speed Supervision Profile (km/h vs Distance to End of Authority m)',
      xAxis: 'Distance to EOA (m)',
      yAxis: 'Speed (km/h)',
      curvePermitted: 'Permitted (P)',
      curveWarning: 'Warning (W)',
      curveSbi: 'Service Brake Int. (SBI)',
      curveEbi: 'Emergency Brake Int. (EBI)',
      curveFixedBlock: 'L2 Fixed-Block Stepped Target',
      davisTitle: 'Davis Aerodynamic & Gradient Equation',
      rollingTerm: 'Rolling Resistance (A)',
      mechanicalTerm: 'Flange & Mechanical (B*v)',
      aeroTerm: 'Aerodynamic Drag (C*v^2)',
      gradientTerm: 'Gravity Grade Force (m*g*sin)',
      totalResistance: 'Total Running Resistance',
      tractionPower: 'Mechanical Traction Power',
      powerUtil: 'Traction Converter Load',
      spacingCompareTitle: 'Block Headway Envelope Comparison',
      l2Spacing: 'ETCS L2 Fixed-Block Spacing',
      l3Spacing: 'ETCS L3 Moving-Block Spacing',
      spacingSaved: 'Track Envelope Reduction',
      effServiceDecel: 'Effective Service Decel.',
      effEmergencyDecel: 'Effective Emergency Decel.',
    },
    regen: {
      heading: '25 kV AC Regenerative Braking Grid & Corridor Throughput',
      subtitle: 'Closed-form kinetic recovery fed back into overhead catenary and UIC 406 L2 vs L3 speed-capacity sweep',
      headwayChartTitle: 'Corridor Throughput Sweep: ETCS L3 Moving-Block vs L2 Fixed-Block (trains/hour)',
      l2HeadwayLabel: 'L2 Fixed-Block (tr/h)',
      l3HeadwayLabel: 'L3 Moving-Block (tr/h)',
      energyFlowTitle: 'Single-Stop Kinetic Energy Recovery Balance',
      kineticPerStop: 'Stored Rotational + Kinetic',
      dragLossPerStop: 'Davis Drag Dissipation',
      gradePotential: 'Grade Potential Contribution',
      recoveredPerStop: 'Returned to 25 kV Grid / Stop',
      recoveryEfficiency: 'Net Kinetic Recovery Ratio',
      peakRegenPower: 'Peak Pantograph Feedback',
      catenaryVoltage: 'Modeled Catenary Voltage',
      dailyRecovery: 'Daily Corridor Recovery',
      annualRecovery: 'Annual Grid Feedback',
      co2Avoided: 'Annual CO2 Displaced',
      netTripSavings: 'Net Trip Energy Offset',
      en50163Status: 'EN 50163 Compliant (<= 27.5 kV)',
    },
    timetable: {
      heading: 'Marey Stringline Timetable Recovery & RailML 3.2 Export',
      subtitle: 'Cascading knock-on delay mitigation under ETCS Level-3 Moving-Block and UNISIG Packet 15 Movement Authority export',
      mareyTitle: 'Marey Time-Distance Stringline Diagram (ZUE -> LUG 180 km)',
      legendScheduled: 'Scheduled Timetable',
      legendL2Delayed: 'L2 Fixed-Block Knock-On',
      legendL3Recovered: 'L3 Moving-Block Recovered',
      knockOnL2: 'L2 Knock-On Delay',
      knockOnL3: 'L3 Knock-On Delay',
      slaL2: 'Swiss 3-Min SLA (L2)',
      slaL3: 'Swiss 3-Min SLA (L3)',
      recoveryStation: 'Target Recovery Station',
      exportHeading: 'RailML 3.2 + ETCS Packet 15 Movement Authority JSON',
      copyJson: 'Copy RailML JSON',
      copied: 'Copied to Clipboard',
      downloadJson: 'Download .json',
      checksumLabel: 'SHA-256 Digest',
      maTableTitle: 'Active Radio Block Centre (RBC) Movement Authorities',
      colTrain: 'Train',
      colNid: 'NID_ENGINE',
      colPos: 'Position',
      colSpeed: 'Actual / Perm.',
      colEoa: 'Dist. EOA',
      colRegen: 'Regen Feed',
      colStatus: 'Supervision',
    },
    footer: {
      specNote: 'Atlas Rail ETCS v3.0 | Swiss Railway Daylight Dispatch Twin | ERTMS/ETCS Baseline 3 R2 & EN 50163',
      parityNote: '1:1 Deterministic Physics Parity (.NET 10 Minimal API + TypeScript)',
    },
  },
  vi: {
    appTitle: 'ATLAS RAIL ETCS',
    appSubtitle: 'Mô Phỏng Hành Lang 3D ETCS Level-3 Khối Di Động, Phanh Tái Sinh 25 kV & Điều Độ Biểu Đồ Chạy Tàu',
    rbcBadge: 'RBC-SBB-GOT-01 TRỰC TUYẾN',
    baselineTag: 'UNISIG SUBSET-026 B3 R2',
    corridorName: 'Hành lang Cao tốc Gotthard-Alpine (ZUE - LUG 180 km)',
    tabs: {
      corridor: '01 Hành Lang 3D',
      braking: '02 Đường Cong Phanh ETCS',
      regen: '03 Lưới Tái Sinh & Giãn Cách',
      timetable: '04 Biểu Đồ & Xuất RailML',
    },
    kpi: {
      headwayThroughput: 'Năng Lực Hành Lang',
      movingBlockBoost: 'Tăng Tải Khối Di Động L3',
      serviceBrakingDist: 'Quãng Đường Phanh Dịch Vụ',
      dailyRegenMwh: 'Điện Tái Sinh 25 kV',
      delayReduction: 'Giảm Trễ Lan Truyền',
      catenaryVoltage: 'Điện Áp Lưới Tiếp Xúc',
      trainsPerHourUnit: 'tàu/giờ',
      vsLevel2: 'so với Khối Cố Định L2',
    },
    controls: {
      title: 'Tham Số Điều Độ Hành Lang',
      rollingStock: 'Đoàn Tàu Cao Tốc EMU',
      signalingMode: 'Cấp Tín Hiệu ETCS',
      level3Moving: 'ETCS L3 Khối Di Động',
      level2Fixed: 'ETCS L2 Khối Cố Định',
      cruiseSpeed: 'Tốc Độ Hành Trình',
      gradient: 'Độ Dốc Tuyến Ray',
      adhesion: 'Độ Bám Bánh-Ray',
      adhesionDry: 'Khô Ráo (mu 1.00)',
      adhesionWet: 'Mưa Ướt (mu 0.88)',
      adhesionFrost: 'Sương Muối (mu 0.78)',
      serviceDecel: 'Giảm Tốc Phanh Dịch Vụ',
      emergencyDecel: 'Giảm Tốc Phanh Khẩn Cấp',
      fixedBlockLen: 'Chiều Dài Khối Cố Định L2',
      regenPulse: 'Xung Phanh Tái Sinh 25 kV',
      regenActive: 'Đang Phát Ngược Lưới',
      regenStandby: 'Chỉ Kéo Hành Trình',
      gridReceptivity: 'Độ Tiếp Nhận Lưới 25 kV',
      dailyTrains: 'Số Chuyến Tàu / Ngày',
      primaryDelay: 'Độ Trễ Sự Cố Ban Đầu',
      scheduledHeadway: 'Giãn Cách Biểu Đồ',
      disruptedTrain: 'Đoàn Tàu Gặp Sự Cố',
      disruptionStation: 'Ga Phát Sinh Sự Cố',
      resetDefaults: 'Khôi Phục Chuẩn SBB',
    },
    scene3d: {
      heading: 'Cầu Cạn Cao Tốc Đường Đôi 3D (300 km/h)',
      subtitle: 'Khung cảnh Three.js tương tác với dải bảo vệ Khối Di Động và xung điện tái sinh 25 kV trên dây tiếp xúc',
      camCorridor: 'HÀNH LANG',
      camCab: 'BUỒNG LÁI',
      camTopdown: 'TOÀN CẢNH',
      legendMovingBlock: 'Vùng Quyền Chạy L3 (An toàn)',
      legendBrakingEnvelope: 'Dải Tiếp Cận Phanh (Vàng)',
      legendRegenPulse: 'Xung Năng Lượng Tái Sinh 25 kV',
      legendFixedBlock: 'Ranh Giới Khối Cố Định L2',
      fallbackNotice: 'Chế độ sơ đồ kiến trúc đường sắt 2D (dự phòng WebGL)',
      liveTelemetry: 'Thông Số Hành Lang Trực Tiếp',
      activeTrains: 'Đoàn Tàu Cao Tốc Đang Chạy',
      spacingLabel: 'Khoảng Cách Giãn Cách An Toàn',
      davisDragLabel: 'Tổng Lực Cản Davis',
      tractionPowerLabel: 'Công Suất Kéo Hành Trình',
      btnPause: 'Tạm dừng',
      btnPlay: 'Chạy 3D',
      btnResetCam: 'Đặt lại góc',
    },
    shortcuts: {
      buttonLabel: 'Phím tắt',
      title: 'Phím tắt Studio',
      tabs: 'Chuyển đổi 4 thẻ điều độ',
      playPause: 'Chạy / Tạm dừng đoàn tàu 3D',
      resetCam: 'Đặt lại góc máy hành lang 3D',
      toggleLang: 'Chuyển đổi ngôn ngữ EN / VI',
      toggleHelp: 'Bật / Tắt bảng phím tắt',
      closeHint: 'Nhấn Esc để đóng',
    },
    braking: {
      heading: 'Giám Sát Đường Cong Phanh ETCS & Lực Cản Davis',
      subtitle: 'Đường cong UNISIG SUBSET-026 Permitted, Warning, SBI & EBI theo Khoảng Cách EOA so với khối cố định L2',
      chartTitle: 'Hồ Sơ Giám Sát Tốc Độ (km/h theo Khoảng Cách đến Điểm Dừng EOA m)',
      xAxis: 'Khoảng Cách đến EOA (m)',
      yAxis: 'Tốc Độ (km/h)',
      curvePermitted: 'Cho Phép (Permitted)',
      curveWarning: 'Cảnh Báo (Warning)',
      curveSbi: 'Can Thiệp Dịch Vụ (SBI)',
      curveEbi: 'Can Thiệp Khẩn Cấp (EBI)',
      curveFixedBlock: 'Bậc Tốc Độ Khối Cố Định L2',
      davisTitle: 'Phương Trình Lực Cản Khí Động Davis & Độ Dốc',
      rollingTerm: 'Lực Cản Lăn Cơ Bản (A)',
      mechanicalTerm: 'Lực Cản Cơ Khí (B*v)',
      aeroTerm: 'Lực Cản Khí Động (C*v^2)',
      gradientTerm: 'Lực Dốc Trọng Trường (m*g*sin)',
      totalResistance: 'Tổng Lực Cản Chuyển Động',
      tractionPower: 'Công Suất Kéo Cơ Học',
      powerUtil: 'Tỷ Lệ Tải Bộ Biến Tần Kéo',
      spacingCompareTitle: 'So Sánh Dải Giãn Cách Giữa Hai Đoàn Tàu',
      l2Spacing: 'Giãn Cách Khối Cố Định ETCS L2',
      l3Spacing: 'Giãn Cách Khối Di Động ETCS L3',
      spacingSaved: 'Tiết Kiệm Chiều Dài Tuyến',
      effServiceDecel: 'Giảm Tốc Dịch Vụ Hiệu Dụng',
      effEmergencyDecel: 'Giảm Tốc Khẩn Cấp Hiệu Dụng',
    },
    regen: {
      heading: 'Lưới Phanh Tái Sinh 25 kV AC & Năng Lực Thông Qua',
      subtitle: 'Tích phân động năng phát ngược lên dây tiếp xúc 25 kV và quét năng lực UIC 406 giữa L2 và L3',
      headwayChartTitle: 'Năng Lực Thông Qua Theo Tốc Độ: ETCS L3 Khối Di Động vs L2 Khối Cố Định (tàu/giờ)',
      l2HeadwayLabel: 'L2 Khối Cố Định (tàu/giờ)',
      l3HeadwayLabel: 'L3 Khối Di Động (tàu/giờ)',
      energyFlowTitle: 'Cân Bằng Động Năng Phanh Tái Sinh Một Lần Dừng',
      kineticPerStop: 'Động Năng Tịnh Tiến & Quay',
      dragLossPerStop: 'Tiêu Hao Lực Cản Davis',
      gradePotential: 'Đóng Góp Thế Năng Độ Dốc',
      recoveredPerStop: 'Thu Hồi Về Lưới 25 kV / Lần',
      recoveryEfficiency: 'Hiệu Suất Thu Hồi Động Năng',
      peakRegenPower: 'Công Suất Phát Ngược Đỉnh',
      catenaryVoltage: 'Điện Áp Dây Tiếp Xúc Mô Phỏng',
      dailyRecovery: 'Sản Lượng Thu Hồi / Ngày',
      annualRecovery: 'Sản Lượng Thu Hồi / Năm',
      co2Avoided: 'Lượng CO2 Cắt Giảm / Năm',
      netTripSavings: 'Tiết Kiệm Điện Năng Hành Trình',
      en50163Status: 'Đạt Chuẩn EN 50163 (<= 27.5 kV)',
    },
    timetable: {
      heading: 'Biểu Đồ Marey Phục Hồi Độ Trễ & Xuất RailML 3.2',
      subtitle: 'Giảm thiểu trễ lan truyền bằng Khối Di Động ETCS Level-3 và xuất gói Movement Authority UNISIG Packet 15',
      mareyTitle: 'Biểu Đồ Thời Gian - Cự Ly Marey (ZUE -> LUG 180 km)',
      legendScheduled: 'Lịch Trình Chuẩn',
      legendL2Delayed: 'Trễ Lan Truyền L2 Cố Định',
      legendL3Recovered: 'Phục Hồi L3 Khối Di Động',
      knockOnL2: 'Trễ Lan Truyền L2',
      knockOnL3: 'Trễ Lan Truyền L3',
      slaL2: 'Đúng Giờ SBB <=3p (L2)',
      slaL3: 'Đúng Giờ SBB <=3p (L3)',
      recoveryStation: 'Ga Phục Hồi Lịch Trình',
      exportHeading: 'Xuất JSON RailML 3.2 + ETCS Packet 15 Movement Authority',
      copyJson: 'Sao Chép JSON RailML',
      copied: 'Đã Sao Chép',
      downloadJson: 'Tải Tệp .json',
      checksumLabel: 'Mã Kiểm Toán SHA-256',
      maTableTitle: 'Quyền Chạy Tàu Đang Hoạt Động Tại Trung Tâm RBC',
      colTrain: 'Mác Tàu',
      colNid: 'NID_ENGINE',
      colPos: 'Lý Trình',
      colSpeed: 'Thực Tế / Cho Phép',
      colEoa: 'Cách EOA',
      colRegen: 'Điện Tái Sinh',
      colStatus: 'Trạng Thái',
    },
    footer: {
      specNote: 'Atlas Rail ETCS v3.0 | Hệ Thống Điều Độ Đường Sắt Chuẩn Thụy Sĩ | ERTMS/ETCS Baseline 3 R2 & EN 50163',
      parityNote: 'Đồng Bộ Vật Lý 1:1 (.NET 10 Minimal API + TypeScript)',
    },
  },
};
