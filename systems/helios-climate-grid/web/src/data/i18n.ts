export type Locale = "en" | "vi";

export interface CopyBundle {
  brandTitle: string;
  brandSubtitle: string;
  editionBadge: string;
  tabs: {
    atmosphere: string;
    wake: string;
    dispatch: string;
    export: string;
  };
  camera: {
    planet: string;
    offshore: string;
    cyclone: string;
  };
  actions: {
    play: string;
    pause: string;
    reset: string;
    shortcuts: string;
    langToggle: string;
    close: string;
    downloadGeojson: string;
    downloadNetcdf: string;
    copyJson: string;
    copied: string;
    syncBackend: string;
    localTwinMode: string;
    liveApiMode: string;
  };
  kpi: {
    geostrophicJet: string;
    aiSkillHorizon: string;
    yawSteeringGain: string;
    renewableShare: string;
    coriolisParam: string;
    rossbyPhase: string;
    cyclonePeak: string;
    day5RmseDrop: string;
    arrayOutput: string;
    wakeLoss: string;
    aepGain: string;
    betzStatus: string;
    curtailmentRate: string;
    avoidedCo2: string;
    bessCycles: string;
    freqMargin: string;
  };
  controls: {
    atmosphereTitle: string;
    latitude: string;
    pressureGradient: string;
    altitude: string;
    rossbyWave: string;
    jetBaseSpeed: string;
    cyclonePressure: string;
    ensembleMembers: string;
    wakeTitle: string;
    freestreamWind: string;
    streamwiseSpacing: string;
    wakeDecay: string;
    thrustCoeff: string;
    powerCoeff: string;
    yawAngle: string;
    windDirection: string;
    layoutAligned: string;
    layoutStaggered: string;
    yawSteeringOn: string;
    yawSteeringOff: string;
    dispatchTitle: string;
    windCapacity: string;
    solarCapacity: string;
    bessPower: string;
    bessEnergy: string;
    peakDemand: string;
    cloudCover: string;
    applyWakeGain: string;
    exportTitle: string;
    scenarioName: string;
    originLat: string;
    originLon: string;
  };
  charts: {
    accTitle: string;
    accSubtitle: string;
    aiEnsembleLabel: string;
    nwpBaselineLabel: string;
    skillThresholdLabel: string;
    leadDayAxis: string;
    dispatchChartTitle: string;
    dispatchChartSubtitle: string;
    windLegend: string;
    solarLegend: string;
    bessLegend: string;
    firmingLegend: string;
    demandLegend: string;
    socLegend: string;
  };
  tables: {
    turbineMatrixTitle: string;
    turbineId: string;
    rowCol: string;
    yaw: string;
    inflow: string;
    deficit: string;
    power: string;
    deflection: string;
    netcdfHeaderTitle: string;
    geojsonPreviewTitle: string;
  };
  status: {
    webglFallbackTitle: string;
    webglFallbackDesc: string;
    reducedMotionNote: string;
    betzEnforced: string;
    betzNominal: string;
    hemisphereNorth: string;
    hemisphereSouth: string;
    regimes: Record<string, string>;
    grades: Record<string, string>;
  };
  shortcutsModal: {
    title: string;
    subtitle: string;
    items: Array<{ key: string; desc: string }>;
  };
}

export const COPY: Record<Locale, CopyBundle> = {
  en: {
    brandTitle: "HELIOS CLIMATE GRID",
    brandSubtitle: "Planetary Atmospheric Circulation, Offshore Wake Steering & Renewable Dispatch Twin",
    editionBadge: "v3.0 OBSERVATORY",
    tabs: {
      atmosphere: "01 3D Planetary Jetstream",
      wake: "02 Offshore Wake Physics",
      dispatch: "03 24h Renewable Dispatch",
      export: "04 Forecast & GeoJSON Export",
    },
    camera: {
      planet: "PLANET",
      offshore: "OFFSHORE ARRAY",
      cyclone: "CYCLONE",
    },
    actions: {
      play: "Resume",
      pause: "Pause",
      reset: "Reset",
      shortcuts: "Keys",
      langToggle: "VI",
      close: "Close",
      downloadGeojson: "Download GeoJSON",
      downloadNetcdf: "Download CF-1.10 NetCDF JSON",
      copyJson: "Copy Bundle",
      copied: "Copied",
      syncBackend: "Verify API",
      localTwinMode: "LOCAL TWIN 1:1",
      liveApiMode: "FASTAPI VERIFIED",
    },
    kpi: {
      geostrophicJet: "Geostrophic Jet Core",
      aiSkillHorizon: "AI Ensemble Skill (ACC >= 0.60)",
      yawSteeringGain: "Yaw Wake-Steering AEP Gain",
      renewableShare: "24h Clean Grid Share",
      coriolisParam: "Coriolis Parameter f",
      rossbyPhase: "Rossby Phase Velocity",
      cyclonePeak: "Cyclone Eye Peak Wind",
      day5RmseDrop: "Day-5 Z500 RMSE Drop",
      arrayOutput: "Offshore Array Output",
      wakeLoss: "Array Wake Deficit Loss",
      aepGain: "Annual Energy Gain",
      betzStatus: "Betz Limit Envelope",
      curtailmentRate: "Curtailment Rate",
      avoidedCo2: "Avoided CO2 (24h)",
      bessCycles: "LFP BESS Daily Cycles",
      freqMargin: "Max Freq Deviation",
    },
    controls: {
      atmosphereTitle: "Synoptic Atmosphere & Rossby Controls",
      latitude: "Latitude (deg)",
      pressureGradient: "250 hPa Gradient (hPa / 100km)",
      altitude: "Jet Altitude (km)",
      rossbyWave: "Rossby Wavenumber m",
      jetBaseSpeed: "Zonal Background Flow U (m/s)",
      cyclonePressure: "Cyclone Central Pressure (hPa)",
      ensembleMembers: "Graph-Ensemble Members",
      wakeTitle: "Jensen Park (1983) Offshore Wind Array",
      freestreamWind: "Freestream Hub Wind v0 (m/s)",
      streamwiseSpacing: "Streamwise Spacing (D)",
      wakeDecay: "Marine Wake Decay k",
      thrustCoeff: "Thrust Coefficient Ct",
      powerCoeff: "Power Coefficient Cp",
      yawAngle: "Upstream Yaw Steering (deg)",
      windDirection: "Wind Inflow Angle (deg)",
      layoutAligned: "Aligned Grid",
      layoutStaggered: "Staggered Offset",
      yawSteeringOn: "Yaw Steering ACTIVE",
      yawSteeringOff: "Yaw Steering OFF",
      dispatchTitle: "24h Multi-GW Wind + Solar + LFP BESS",
      windCapacity: "Offshore Wind Fleet (GW)",
      solarCapacity: "Utility Solar PV (GW)",
      bessPower: "LFP BESS Inverter Power (GW)",
      bessEnergy: "LFP BESS Storage Energy (GWh)",
      peakDemand: "System Peak Load (GW)",
      cloudCover: "Synoptic Cloud Cover (%)",
      applyWakeGain: "Coupled Wake-Steering Boost (%)",
      exportTitle: "CF-1.10 NetCDF Metadata & RFC 7946 GeoJSON",
      scenarioName: "Scenario Identifier",
      originLat: "Offshore Hub Latitude (deg)",
      originLon: "Offshore Hub Longitude (deg)",
    },
    charts: {
      accTitle: "10-Day Ensemble Weather Skill (Z500 ACC)",
      accSubtitle: "AI Graph-Ensemble vs Physics NWP anomaly correlation decay",
      aiEnsembleLabel: "AI Graph-Ensemble",
      nwpBaselineLabel: "Physics NWP",
      skillThresholdLabel: "Skillful Threshold (0.60)",
      leadDayAxis: "Forecast Lead Time (Days 1-10)",
      dispatchChartTitle: "24-Hour Renewable Grid Load Stack (GW)",
      dispatchChartSubtitle: "Offshore Wind, Solar PV, LFP BESS discharge, firming & SoC ribbon",
      windLegend: "Offshore Wind",
      solarLegend: "Solar PV",
      bessLegend: "LFP BESS",
      firmingLegend: "Firming Reserve",
      demandLegend: "Grid Demand",
      socLegend: "BESS SoC %",
    },
    tables: {
      turbineMatrixTitle: "Per-Turbine Jensen Wake & Yaw Telemetry",
      turbineId: "Turbine",
      rowCol: "Grid",
      yaw: "Yaw",
      inflow: "Inflow",
      deficit: "Deficit",
      power: "Output",
      deflection: "Wake Shift",
      netcdfHeaderTitle: "CF-1.10 NetCDF-4 Metadata Descriptor",
      geojsonPreviewTitle: "RFC 7946 GeoJSON Dispatch FeatureCollection",
    },
    status: {
      webglFallbackTitle: "Atmospheric Vector Observatory Fallback",
      webglFallbackDesc: "WebGL hardware acceleration unavailable; displaying live analytical telemetry diagram.",
      reducedMotionNote: "Reduced Motion Active",
      betzEnforced: "BETZ CAP ENFORCED (16/27)",
      betzNominal: "SUB-BETZ PHYSICAL",
      hemisphereNorth: "Northern (Right Deflection)",
      hemisphereSouth: "Southern (Left Deflection)",
      regimes: {
        BLOCKING_OMEGA: "Omega Blocking Ridge",
        RETROGRADING_TROUGH: "Retrograding Rossby Trough",
        ZONAL_JET_SURGE: "Zonal Jetstream Surge",
        PROGRESSIVE_ROSSBY: "Progressive Rossby Wave",
      },
      grades: {
        OPTIMAL_TIER_1: "TIER-1 OPTIMAL",
        STABLE_NOMINAL: "STABLE NOMINAL",
        RESERVE_WATCH: "RESERVE WATCH",
      },
    },
    shortcutsModal: {
      title: "Observatory Keyboard Shortcuts",
      subtitle: "Single-key navigation across 3D camera, physics solver, and bilingual HUD",
      items: [
        { key: "1 - 4", desc: "Switch across the 4 observatory modules" },
        { key: "Space", desc: "Pause or resume live 3D atmospheric & turbine animation" },
        { key: "R", desc: "Reset camera preset and restore calibrated baseline physics" },
        { key: "L", desc: "Toggle English / Vietnamese interface immediately" },
        { key: "?", desc: "Open or close this keyboard shortcuts legend" },
        { key: "Esc", desc: "Dismiss active modal overlay" },
      ],
    },
  },
  vi: {
    brandTitle: "HELIOS CLIMATE GRID",
    brandSubtitle: "Mô phỏng Hoàn lưu Khí quyển 3D, Hiệu ứng Đuôi Gió Ngoài khơi & Cân bằng Lưới Tái tạo",
    editionBadge: "v3.0 ĐÀI QUAN TRẮC",
    tabs: {
      atmosphere: "01 Dòng Tia Hành Tinh 3D",
      wake: "02 Vật Lý Đuôi Gió Ngoài Khơi",
      dispatch: "03 Điều Độ Lưới Tái Tạo 24h",
      export: "04 Xuất Dự Báo & GeoJSON",
    },
    camera: {
      planet: "HÀNH TINH",
      offshore: "TRANG TRẠI GIÓ",
      cyclone: "TÂM BÃO",
    },
    actions: {
      play: "Tiếp tục",
      pause: "Tạm dừng",
      reset: "Đặt lại",
      shortcuts: "Phím tắt",
      langToggle: "EN",
      close: "Đóng",
      downloadGeojson: "Tải xuống GeoJSON",
      downloadNetcdf: "Tải Metadata NetCDF CF-1.10",
      copyJson: "Sao chép Gói dữ liệu",
      copied: "Đã sao chép",
      syncBackend: "Kiểm chứng API",
      localTwinMode: "BẢN SAO 1:1 NỘI BỘ",
      liveApiMode: "FASTAPI ĐÃ XÁC THỰC",
    },
    kpi: {
      geostrophicJet: "Vận tốc Dòng tia Địa chuyển",
      aiSkillHorizon: "Tầm dự báo AI (ACC >= 0.60)",
      yawSteeringGain: "Tăng trưởng AEP Điều hướng Yaw",
      renewableShare: "Tỷ lệ Năng lượng Sạch 24h",
      coriolisParam: "Tham số Coriolis f",
      rossbyPhase: "Vận tốc Pha Sóng Rossby",
      cyclonePeak: "Gió cực đại Tâm bão",
      day5RmseDrop: "Giảm RMSE Z500 Ngày 5",
      arrayOutput: "Công suất Trang trại Gió",
      wakeLoss: "Tổn thất Đuôi gió Jensen",
      aepGain: "Sản lượng Năm Tăng thêm",
      betzStatus: "Giới hạn Vật lý Betz",
      curtailmentRate: "Tỷ lệ Cắt giảm Công suất",
      avoidedCo2: "CO2 Cắt giảm (24h)",
      bessCycles: "Chu kỳ Pin LFP BESS/ngày",
      freqMargin: "Độ lệch Tần số Cực đại",
    },
    controls: {
      atmosphereTitle: "Điều khiển Khí quyển & Sóng Rossby",
      latitude: "Vĩ độ (độ)",
      pressureGradient: "Gradient Áp suất 250 hPa (hPa/100km)",
      altitude: "Độ cao Dòng tia (km)",
      rossbyWave: "Số sóng Rossby m",
      jetBaseSpeed: "Dòng chảy Nền Vĩ tuyến U (m/s)",
      cyclonePressure: "Áp suất Tâm bão (hPa)",
      ensembleMembers: "Số thành viên Tổ hợp AI",
      wakeTitle: "Mô hình Đuôi gió Jensen Park (1983)",
      freestreamWind: "Vận tốc Gió Tự do v0 (m/s)",
      streamwiseSpacing: "Khoảng cách Dọc chiều gió (D)",
      wakeDecay: "Hệ số Suy hao Đuôi gió Biển k",
      thrustCoeff: "Hệ số Lực đẩy Ct",
      powerCoeff: "Hệ số Công suất Cp",
      yawAngle: "Góc Xoay Yaw Điều hướng (độ)",
      windDirection: "Góc Hướng Gió vào (độ)",
      layoutAligned: "Lưới Thẳng hàng",
      layoutStaggered: "Lưới So le",
      yawSteeringOn: "Điều hướng Yaw ĐANG BẬT",
      yawSteeringOff: "Điều hướng Yaw TẮT",
      dispatchTitle: "Điều độ 24h Gió + Mặt trời + Pin LFP",
      windCapacity: "Công suất Điện gió Ngoài khơi (GW)",
      solarCapacity: "Công suất Điện Mặt trời (GW)",
      bessPower: "Công suất Inverter LFP BESS (GW)",
      bessEnergy: "Dung lượng Lưu trữ LFP BESS (GWh)",
      peakDemand: "Phụ tải Đỉnh Hệ thống (GW)",
      cloudCover: "Độ phủ Mây Synoptic (%)",
      applyWakeGain: "Tăng cường Điều hướng Yaw (%)",
      exportTitle: "Metadata NetCDF CF-1.10 & GeoJSON RFC 7946",
      scenarioName: "Mã Kịch bản Dự báo",
      originLat: "Vĩ độ Trạm Ngoài khơi (độ)",
      originLon: "Kinh độ Trạm Ngoài khơi (độ)",
    },
    charts: {
      accTitle: "Độ chính xác Tổ hợp 10 Ngày (Z500 ACC)",
      accSubtitle: "So sánh suy giảm tương quan dị thường AI Graph-Ensemble vs NWP vật lý",
      aiEnsembleLabel: "AI Graph-Ensemble",
      nwpBaselineLabel: "NWP Vật lý",
      skillThresholdLabel: "Ngưỡng Hữu ích (0.60)",
      leadDayAxis: "Hạn Dự báo (Ngày 1-10)",
      dispatchChartTitle: "Biểu đồ Phụ tải Lưới Tái tạo 24 Giờ (GW)",
      dispatchChartSubtitle: "Điện gió ngoài khơi, Mặt trời, xả Pin LFP BESS, dự phòng & SoC",
      windLegend: "Gió Ngoài khơi",
      solarLegend: "Mặt trời PV",
      bessLegend: "Xả LFP BESS",
      firmingLegend: "Nguồn Dự phòng",
      demandLegend: "Phụ tải Lưới",
      socLegend: "Mức Pin SoC %",
    },
    tables: {
      turbineMatrixTitle: "Thông số Đuôi gió Jensen & Xoay Yaw Từng Tuabin",
      turbineId: "Tuabin",
      rowCol: "Vị trí",
      yaw: "Góc Yaw",
      inflow: "Gió vào",
      deficit: "Suy giảm",
      power: "Công suất",
      deflection: "Lệch đuôi",
      netcdfHeaderTitle: "Mô tả Metadata NetCDF-4 Chuẩn CF-1.10",
      geojsonPreviewTitle: "Tập Dữ liệu Điều độ GeoJSON Chuẩn RFC 7946",
    },
    status: {
      webglFallbackTitle: "Chế độ Dự phòng Vector Quan trắc Khí quyển",
      webglFallbackDesc: "Trình duyệt không bật WebGL phần cứng; hiển thị sơ đồ phân tích trực quan.",
      reducedMotionNote: "Giảm Chuyển động",
      betzEnforced: "GIỚI HẠN BETZ (16/27)",
      betzNominal: "TRONG NGƯỠNG BETZ",
      hemisphereNorth: "Bắc Bán cầu (Lệch Phải)",
      hemisphereSouth: "Nam Bán cầu (Lệch Trái)",
      regimes: {
        BLOCKING_OMEGA: "Áp cao Chặn Omega",
        RETROGRADING_TROUGH: "Rãnh Rossby Ngược pha",
        ZONAL_JET_SURGE: "Xung Dòng tia Vĩ tuyến",
        PROGRESSIVE_ROSSBY: "Sóng Rossby Thuận pha",
      },
      grades: {
        OPTIMAL_TIER_1: "TỐI ƯU CẤP 1",
        STABLE_NOMINAL: "ỔN ĐỊNH ĐỊNH MỨC",
        RESERVE_WATCH: "CẢNH BÁO DỰ PHÒNG",
      },
    },
    shortcutsModal: {
      title: "Phím tắt Đài Quan trắc",
      subtitle: "Điều hướng nhanh giữa camera 3D, mô hình vật lý và giao diện song ngữ",
      items: [
        { key: "1 - 4", desc: "Chuyển đổi giữa 4 phân hệ quan trắc và điều độ" },
        { key: "Space", desc: "Tạm dừng hoặc tiếp tục mô phỏng khí quyển và tuabin 3D" },
        { key: "R", desc: "Đặt lại góc nhìn camera và thông số vật lý chuẩn" },
        { key: "L", desc: "Chuyển đổi nhanh giữa giao diện Tiếng Anh và Tiếng Việt" },
        { key: "?", desc: "Mở hoặc đóng bảng hướng dẫn phím tắt này" },
        { key: "Esc", desc: "Đóng cửa sổ hộp thoại đang mở" },
      ],
    },
  },
};
