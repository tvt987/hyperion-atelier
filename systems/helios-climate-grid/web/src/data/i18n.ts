export type Locale = "en" | "vi";

export interface CopyBundle {
  brandTitle: string;
  brandSubtitle: string;
  editionBadge: string;
  drawerTabs: {
    ensemble: string;
    wake: string;
    dispatch: string;
    export: string;
  };
  tabs: {
    atmosphere: string;
    wake: string;
    dispatch: string;
    export: string;
  };
  camera: {
    horizon: string;
    offshore: string;
    cyclone: string;
    gridflow: string;
  };
  lighting: {
    golden: string;
    noon: string;
    night: string;
  };
  presets: {
    title: string;
    nominal: string;
    cat5: string;
    retrograde: string;
    staggered: string;
  };
  hud: {
    jetCore: string;
    cycloneVmax: string;
    rossbyPhase: string;
    parkOutput: string;
    yawGain: string;
    bessSoc: string;
    orbitalPickHint: string;
    offshorePickHint: string;
    inspectorBtn: string;
    hideControls: string;
    showControls: string;
  };
  dock: {
    mode24h: string;
    mode10d: string;
    wakeDiff: string;
    wakeDiffActive: string;
    dayPrefix: string;
  };
  director: {
    ariaLabel: string;
    autoOn: string;
    autoOff: string;
    tourIdle: string;
    tourActivePrefix: string;
    soundOn: string;
    soundOff: string;
    tourStops: {
      hvdc_crane_sov: string;
      helipad_touchdown: string;
      wind_corridor: string;
      panoramic_grid: string;
    };
    phases: {
      approach: string;
      touchdown: string;
      gale_feather: string;
      clean_dispatch: string;
    };
    phaseSummary: {
      approach: string;
      touchdown: string;
      gale_feather: string;
      clean_dispatch: string;
    };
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
    printBrief: string;
    copyJson: string;
    copied: string;
    copyReplayUrl: string;
    replayCopied: string;
    syncBackend: string;
    localTwinMode: string;
    liveApiMode: string;
    docsLauncher: string;
  };
  kpi: {
    geostrophicJet: string;
    aiSkillHorizon: string;
    yawSteeringGain: string;
    renewableShare: string;
    coriolisParam: string;
    rossbyPhase: string;
    cyclonePeak: string;
    hollandPeak: string;
    day5RmseDrop: string;
    arrayOutput: string;
    wakeLoss: string;
    aepGain: string;
    betzStatus: string;
    curtailmentRate: string;
    avoidedCo2: string;
    bessCycles: string;
    freqMargin: string;
    bessBalance: string;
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
    hydroCapacity: string;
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
    hollandTitle: string;
    hollandSubtitle: string;
    hollandWindLegend: string;
    hollandPressureLegend: string;
    dispatchChartTitle: string;
    dispatchChartSubtitle: string;
    windLegend: string;
    solarLegend: string;
    hydroLegend: string;
    bessLegend: string;
    firmingLegend: string;
    demandLegend: string;
    socLegend: string;
    strategyCompareTitle: string;
    stratBaseline: string;
    stratYaw: string;
    stratStaggered: string;
  };
  tables: {
    turbineMatrixTitle: string;
    turbineSelectedHint: string;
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
    bessPass: string;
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
    brandSubtitle: "Synoptic Globe, North Sea Offshore Wake & 24h Renewable Dispatch Twin",
    editionBadge: "v5.0 SYNOPTIC",
    drawerTabs: {
      ensemble: "Ensemble",
      wake: "Wake",
      dispatch: "Grid 24h",
      export: "Export",
    },
    tabs: {
      atmosphere: "Ensemble",
      wake: "Wake",
      dispatch: "Grid 24h",
      export: "Export",
    },
    camera: {
      horizon: "ISS Horizon",
      offshore: "North Sea",
      cyclone: "Cyclone",
      gridflow: "Grid Flow",
    },
    lighting: {
      golden: "Golden",
      noon: "Noon",
      night: "Night",
    },
    presets: {
      title: "Mission Scenarios",
      nominal: "North Sea",
      cat5: "Cat-5 Eye",
      retrograde: "Retrograde",
      staggered: "Staggered",
    },
    hud: {
      jetCore: "Jet",
      cycloneVmax: "Holland Vmax",
      rossbyPhase: "Rossby cx",
      parkOutput: "Park",
      yawGain: "Yaw Gain",
      bessSoc: "BESS SoC",
      orbitalPickHint: "Click Cyclone or North Sea Hub",
      offshorePickHint: "Click any WTG or HVDC Hub",
      inspectorBtn: "Analytics",
      hideControls: "Hide",
      showControls: "Controls",
    },
    dock: {
      mode24h: "24h Grid",
      mode10d: "10d Skill",
      wakeDiff: "A/B Wake",
      wakeDiffActive: "A/B WAKE DIFF",
      dayPrefix: "D",
    },
    director: {
      ariaLabel: "Offshore Operations Choreography Director",
      autoOn: "Auto: ON",
      autoOff: "Auto: OFF",
      tourIdle: "Tour",
      tourActivePrefix: "Tour",
      soundOn: "Sound: ON",
      soundOff: "Sound: OFF",
      tourStops: {
        hvdc_crane_sov: "HVDC Crane, LiDAR & SOV",
        helipad_touchdown: "H145 & W2W Gangway",
        wind_corridor: "20-WTG Corridor",
        panoramic_grid: "Climate Grid",
      },
      phases: {
        approach: "01 Heli Approach",
        touchdown: "02 Helipad Touchdown",
        gale_feather: "03 Gale Feather",
        clean_dispatch: "04 100% Clean Dispatch",
      },
      phaseSummary: {
        approach: "H145 HAPI optical glide-slope, crane slew-clear & SOV inbound",
        touchdown: "Flush H145 helipad lock & SOV Walk-to-Work gangway bridge",
        gale_feather: "Force-11 gale blade feather, crane storm-cradle & SOV stand-off",
        clean_dispatch: "100% net-zero HVDC surge, active crane hoist & H145 patrol",
      },
    },
    actions: {
      play: "Play",
      pause: "Pause",
      reset: "Reset",
      shortcuts: "Keys",
      langToggle: "VI",
      close: "Close",
      downloadGeojson: "GeoJSON",
      downloadNetcdf: "NetCDF JSON",
      printBrief: "A4 Print Brief",
      copyJson: "Copy Bundle",
      copied: "Copied",
      copyReplayUrl: "Copy ?replay= Proof",
      replayCopied: "Replay Link Copied",
      syncBackend: "Verify Live API",
      localTwinMode: "DETERMINISTIC TWIN",
      liveApiMode: "LIVE API",
      docsLauncher: "Docs & Tech",
    },
    kpi: {
      geostrophicJet: "Jet Core",
      aiSkillHorizon: "AI Skill",
      yawSteeringGain: "Yaw AEP",
      renewableShare: "Clean Grid",
      coriolisParam: "Coriolis f",
      rossbyPhase: "Rossby cx",
      cyclonePeak: "Cyclone Wind",
      hollandPeak: "Holland Vmax",
      day5RmseDrop: "D5 RMSE Drop",
      arrayOutput: "Array Output",
      wakeLoss: "Wake Loss",
      aepGain: "AEP Gain",
      betzStatus: "Betz Envelope",
      curtailmentRate: "Curtailment",
      avoidedCo2: "Avoided CO2",
      bessCycles: "BESS Cycles",
      freqMargin: "Max Freq Dev",
      bessBalance: "BESS Error",
    },
    controls: {
      atmosphereTitle: "Synoptic & Rossby",
      latitude: "Latitude (deg)",
      pressureGradient: "250 hPa Grad",
      altitude: "Jet Alt (km)",
      rossbyWave: "Rossby Wave m",
      jetBaseSpeed: "Zonal Flow U",
      cyclonePressure: "Cyclone hPa",
      ensembleMembers: "AI Members",
      wakeTitle: "North Sea Wind",
      freestreamWind: "Wind v0 (m/s)",
      streamwiseSpacing: "Row Space (D)",
      wakeDecay: "Wake Decay k",
      thrustCoeff: "Thrust Ct",
      powerCoeff: "Power Cp",
      yawAngle: "Yaw Steer (deg)",
      windDirection: "Wind Dir (deg)",
      layoutAligned: "Aligned",
      layoutStaggered: "Staggered",
      yawSteeringOn: "Yaw ON",
      yawSteeringOff: "Yaw OFF",
      dispatchTitle: "24h Wind + Solar + Hydro + BESS",
      windCapacity: "Offshore Wind (GW)",
      solarCapacity: "Solar PV (GW)",
      hydroCapacity: "Hydro Reserve (GW)",
      bessPower: "BESS Power (GW)",
      bessEnergy: "BESS Energy (GWh)",
      peakDemand: "Peak Load (GW)",
      cloudCover: "Cloud Cover (%)",
      applyWakeGain: "Wake Boost (%)",
      exportTitle: "CF-1.10 NetCDF & RFC 7946 GeoJSON",
      scenarioName: "Scenario ID",
      originLat: "Hub Lat (deg)",
      originLon: "Hub Lon (deg)",
    },
    charts: {
      accTitle: "10-Day Z500 Ensemble Skill (ACC)",
      accSubtitle: "AI Graph-Ensemble spread vs Physics NWP",
      aiEnsembleLabel: "AI Ensemble",
      nwpBaselineLabel: "Physics NWP",
      skillThresholdLabel: "Skill 0.60",
      leadDayAxis: "Forecast Lead (Days 1-10)",
      hollandTitle: "Holland (1980) Radial Cyclone V(r)",
      hollandSubtitle: "Axisymmetric gradient wind & sea-level pressure",
      hollandWindLegend: "Gradient V(r) m/s",
      hollandPressureLegend: "Pressure P(r) hPa",
      dispatchChartTitle: "24-Hour Renewable Dispatch Stack (GW)",
      dispatchChartSubtitle: "Wind, Solar, Hydro, BESS discharge & SoC ribbon",
      windLegend: "Wind",
      solarLegend: "Solar",
      hydroLegend: "Hydro",
      bessLegend: "BESS",
      firmingLegend: "Firming",
      demandLegend: "Demand",
      socLegend: "SoC %",
      strategyCompareTitle: "3-Strategy Yaw & Layout Comparator",
      stratBaseline: "Aligned 0 deg",
      stratYaw: "Yaw Steered",
      stratStaggered: "Staggered",
    },
    tables: {
      turbineMatrixTitle: "20-Turbine North Sea Array (Click Cell)",
      turbineSelectedHint: "Selected Turbine Telemetry",
      turbineId: "WTG",
      rowCol: "Row/Col",
      yaw: "Yaw",
      inflow: "Inflow",
      deficit: "Deficit",
      power: "Power",
      deflection: "Shift",
      netcdfHeaderTitle: "CF-1.10 NetCDF-4 Metadata",
      geojsonPreviewTitle: "RFC 7946 GeoJSON FeatureCollection",
    },
    status: {
      webglFallbackTitle: "Atmospheric Vector Observatory Fallback",
      webglFallbackDesc: "WebGL hardware acceleration unavailable; live analytical telemetry remains active.",
      reducedMotionNote: "Reduced Motion",
      betzEnforced: "BETZ CAPPED (16/27)",
      betzNominal: "SUB-BETZ OK",
      bessPass: "CONSERVED < 1e-3 MWh",
      hemisphereNorth: "North (Right)",
      hemisphereSouth: "South (Left)",
      regimes: {
        BLOCKING_OMEGA: "Omega Block",
        RETROGRADING_TROUGH: "Retrograde",
        ZONAL_JET_SURGE: "Jet Surge",
        PROGRESSIVE_ROSSBY: "Progressive",
      },
      grades: {
        OPTIMAL_TIER_1: "TIER-1 OPTIMAL",
        STABLE_NOMINAL: "STABLE NOMINAL",
        RESERVE_WATCH: "RESERVE WATCH",
      },
    },
    shortcutsModal: {
      title: "Mission Command Shortcuts",
      subtitle: "Single-key access to cameras, lighting, drawers, and physics playback",
      items: [
        { key: "1-4 / T", desc: "Switch cameras (ISS, North Sea, Cyclone, Grid) or toggle 4-stop Tour" },
        { key: "Space", desc: "Pause or resume live 3D orbital & offshore wind animation" },
        { key: "D", desc: "Toggle A/B unsteered vs yaw-steered 3D wake comparison" },
        { key: "R", desc: "Reset orbit camera and restore calibrated baseline parameters" },
        { key: "L", desc: "Switch between English and Vietnamese immediately" },
        { key: "? / Esc", desc: "Toggle shortcuts help or close active drawer modal" },
      ],
    },
  },
  vi: {
    brandTitle: "HELIOS CLIMATE GRID",
    brandSubtitle: "Quả Cầu Khí Quyển Đồng Đẳng, Đuôi Gió Biển Bắc & Điều Độ Lưới 24h",
    editionBadge: "v5.0 ĐỒNG ĐẲNG",
    drawerTabs: {
      ensemble: "Tổ Hợp",
      wake: "Đuôi Gió",
      dispatch: "Lưới 24h",
      export: "Xuất Dữ",
    },
    tabs: {
      atmosphere: "Tổ Hợp",
      wake: "Đuôi Gió",
      dispatch: "Lưới 24h",
      export: "Xuất Dữ",
    },
    camera: {
      horizon: "Quỹ Đạo ISS",
      offshore: "Biển Bắc",
      cyclone: "Tâm Bão",
      gridflow: "Lưới HVDC",
    },
    lighting: {
      golden: "Hoàng Hôn",
      noon: "Ban Trưa",
      night: "Ban Đêm",
    },
    presets: {
      title: "Kịch Bản Vận Hành",
      nominal: "Biển Bắc",
      cat5: "Siêu Bão",
      retrograde: "Nghịch Pha",
      staggered: "Lưới So Le",
    },
    hud: {
      jetCore: "Dòng Tia",
      cycloneVmax: "Gió Holland",
      rossbyPhase: "Pha Rossby",
      parkOutput: "Công Suất",
      yawGain: "Lợi Yaw",
      bessSoc: "Pin BESS",
      orbitalPickHint: "Chạm Tâm Bão hoặc Biển Bắc",
      offshorePickHint: "Chạm Tuabin hoặc Trạm HVDC",
      inspectorBtn: "Phân Tích",
      hideControls: "Ẩn",
      showControls: "Điều Khiển",
    },
    dock: {
      mode24h: "Lưới 24h",
      mode10d: "Dự Báo 10d",
      wakeDiff: "So Sánh A/B",
      wakeDiffActive: "ĐỐI CHIẾU ĐUÔI GIÓ",
      dayPrefix: "N",
    },
    director: {
      ariaLabel: "Đạo Diễn Vận Hành Trạm Điện Gió Ngoài Khơi",
      autoOn: "Tự Động: BẬT",
      autoOff: "Tự Động: TẮT",
      tourIdle: "Tham Quan",
      tourActivePrefix: "Tour",
      soundOn: "Âm Thanh: BẬT",
      soundOff: "Âm Thanh: TẮT",
      tourStops: {
        hvdc_crane_sov: "Cẩu HVDC, LiDAR & Tàu SOV",
        helipad_touchdown: "Hạ Cánh H145 & Cầu W2W",
        wind_corridor: "Hành Lang 20 Tuabin",
        panoramic_grid: "Toàn Cảnh Lưới Gió",
      },
      phases: {
        approach: "01 Trực Thăng Tiếp Cận Trạm",
        touchdown: "02 Hạ Cánh Bãi Đáp Trạm HVDC",
        gale_feather: "03 Bảo Vệ Cánh Quạt Bão Cấp 11",
        clean_dispatch: "04 Phát Lưới Sạch 100% HVDC",
      },
      phaseSummary: {
        approach: "H145 tiếp cận đèn dẫn HAPI, cần cẩu xoay tránh & tàu SOV áp mạn",
        touchdown: "Hạ cánh phẳng H145, đồng bộ SCADA & nối cầu Walk-to-Work tàu SOV",
        gale_feather: "Xoay cánh bảo vệ bão cấp 11, gập cẩu chống bão & tàu SOV lùi an toàn",
        clean_dispatch: "Phát lưới sạch 100% HVDC, cần cẩu chuyển tải & H145 tuần tra",
      },
    },
    actions: {
      play: "Chạy",
      pause: "Dừng",
      reset: "Đặt Lại",
      shortcuts: "Phím",
      langToggle: "EN",
      close: "Đóng",
      downloadGeojson: "GeoJSON",
      downloadNetcdf: "NetCDF JSON",
      printBrief: "In Báo Cáo A4",
      copyJson: "Sao Chép",
      copied: "Đã Chép",
      copyReplayUrl: "Chép Link ?replay=",
      replayCopied: "Đã Chép ?replay=",
      syncBackend: "Kiểm Chứng API",
      localTwinMode: "BẢN SAO 1:1",
      liveApiMode: "API TRỰC TIẾP",
      docsLauncher: "Tài Liệu",
    },
    kpi: {
      geostrophicJet: "Dòng Tia",
      aiSkillHorizon: "Tầm AI",
      yawSteeringGain: "Lợi Yaw",
      renewableShare: "Lưới Sạch",
      coriolisParam: "Coriolis f",
      rossbyPhase: "Pha Rossby",
      cyclonePeak: "Gió Bão",
      hollandPeak: "Gió Holland",
      day5RmseDrop: "Giảm RMSE N5",
      arrayOutput: "Công Suất",
      wakeLoss: "Tổn Thất",
      aepGain: "Tăng AEP",
      betzStatus: "Giới Hạn Betz",
      curtailmentRate: "Cắt Giảm",
      avoidedCo2: "Giảm CO2",
      bessCycles: "Chu Kỳ Pin",
      freqMargin: "Lệch Tần Số",
      bessBalance: "Sai Số BESS",
    },
    controls: {
      atmosphereTitle: "Khí Quyển Rossby",
      latitude: "Vĩ Độ (độ)",
      pressureGradient: "Gradient 250 hPa",
      altitude: "Độ Cao Tia (km)",
      rossbyWave: "Số Sóng m",
      jetBaseSpeed: "Dòng Nền U",
      cyclonePressure: "Áp Suất Bão",
      ensembleMembers: "Tổ Hợp AI",
      wakeTitle: "Điện Gió Biển Bắc",
      freestreamWind: "Gió v0 (m/s)",
      streamwiseSpacing: "Khoảng Cách (D)",
      wakeDecay: "Suy Hao k",
      thrustCoeff: "Lực Đẩy Ct",
      powerCoeff: "Hệ Số Cp",
      yawAngle: "Góc Yaw (độ)",
      windDirection: "Hướng Gió (độ)",
      layoutAligned: "Thẳng Hàng",
      layoutStaggered: "So Le",
      yawSteeringOn: "Bật Yaw",
      yawSteeringOff: "Tắt Yaw",
      dispatchTitle: "Điều Độ 24h Gió + PV + Thủy + Pin",
      windCapacity: "Gió Ngoài Khơi (GW)",
      solarCapacity: "Mặt Trời PV (GW)",
      hydroCapacity: "Thủy Điện (GW)",
      bessPower: "Inverter Pin (GW)",
      bessEnergy: "Dung Lượng (GWh)",
      peakDemand: "Tải Đỉnh (GW)",
      cloudCover: "Độ Mây (%)",
      applyWakeGain: "Tăng Yaw (%)",
      exportTitle: "NetCDF CF-1.10 & GeoJSON RFC 7946",
      scenarioName: "Mã Kịch Bản",
      originLat: "Vĩ Độ Trạm",
      originLon: "Kinh Độ Trạm",
    },
    charts: {
      accTitle: "Độ Chính Xác Tổ Hợp 10 Ngày (ACC)",
      accSubtitle: "Biên độ AI Graph-Ensemble so với NWP vật lý",
      aiEnsembleLabel: "AI Tổ Hợp",
      nwpBaselineLabel: "NWP Vật Lý",
      skillThresholdLabel: "Ngưỡng 0.60",
      leadDayAxis: "Hạn Dự Báo (Ngày 1-10)",
      hollandTitle: "Mặt Cắt Gió Bão Holland (1980) V(r)",
      hollandSubtitle: "Vận tốc gió gradient & áp suất xuyên tâm",
      hollandWindLegend: "Gió V(r) m/s",
      hollandPressureLegend: "Áp suất P(r) hPa",
      dispatchChartTitle: "Phụ Tải Lưới Tái Tạo 24 Giờ (GW)",
      dispatchChartSubtitle: "Gió, Mặt trời, Thủy điện, Pin BESS & đường SoC",
      windLegend: "Gió",
      solarLegend: "PV",
      hydroLegend: "Thủy",
      bessLegend: "Pin",
      firmingLegend: "Dự Phòng",
      demandLegend: "Phụ Tải",
      socLegend: "SoC %",
      strategyCompareTitle: "So Sánh 3 Chiến Lược Điều Hướng",
      stratBaseline: "Thẳng 0 độ",
      stratYaw: "Xoay Yaw",
      stratStaggered: "So Le",
    },
    tables: {
      turbineMatrixTitle: "Ma Trận 20 Tuabin Biển Bắc (Chọn Ô)",
      turbineSelectedHint: "Thông Số Tuabin Đang Chọn",
      turbineId: "Mã",
      rowCol: "Hàng/Cột",
      yaw: "Yaw",
      inflow: "Gió Vào",
      deficit: "Suy Hao",
      power: "Công Suất",
      deflection: "Lệch",
      netcdfHeaderTitle: "Metadata NetCDF-4 CF-1.10",
      geojsonPreviewTitle: "Tập Dữ Liệu GeoJSON RFC 7946",
    },
    status: {
      webglFallbackTitle: "Chế Độ Dự Phòng Quan Trắc Vector",
      webglFallbackDesc: "Không có WebGL phần cứng; hệ thống phân tích toán học vẫn hoạt động.",
      reducedMotionNote: "Giảm Chuyển Động",
      betzEnforced: "GIỚI HẠN BETZ (16/27)",
      betzNominal: "ĐẠT CHUẨN BETZ",
      bessPass: "BẢO TOÀN < 1e-3 MWh",
      hemisphereNorth: "Bắc (Phải)",
      hemisphereSouth: "Nam (Trái)",
      regimes: {
        BLOCKING_OMEGA: "Chặn Omega",
        RETROGRADING_TROUGH: "Nghịch Pha",
        ZONAL_JET_SURGE: "Xung Dòng Tia",
        PROGRESSIVE_ROSSBY: "Thuận Pha",
      },
      grades: {
        OPTIMAL_TIER_1: "TỐI ƯU CẤP 1",
        STABLE_NOMINAL: "ỔN ĐỊNH",
        RESERVE_WATCH: "CẢNH BÁO",
      },
    },
    shortcutsModal: {
      title: "Phím Tắt Đài Chỉ Huy",
      subtitle: "Điều khiển nhanh góc nhìn 3D, ánh sáng, phân tích và mô phỏng",
      items: [
        { key: "1-4 / T", desc: "Chuyển góc nhìn (ISS, Biển Bắc, Tâm bão, HVDC) hoặc bật Tour 4 chặng" },
        { key: "Space", desc: "Tạm dừng hoặc chạy tiếp mô phỏng khí quyển & tuabin 3D" },
        { key: "D", desc: "Bật / tắt lớp đối chiếu A/B đuôi gió xoay Yaw" },
        { key: "R", desc: "Đặt lại góc nhìn camera và khôi phục thông số chuẩn" },
        { key: "L", desc: "Chuyển đổi tức thì giữa Tiếng Anh và Tiếng Việt" },
        { key: "? / Esc", desc: "Mở bảng phím tắt hoặc đóng hộp thoại đang mở" },
      ],
    },
  },
};
