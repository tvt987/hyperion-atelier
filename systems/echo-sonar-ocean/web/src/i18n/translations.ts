/**
 * Concise, zero-truncation EN / VI bilingual dictionary for Echo Sonar v4.0.
 * Zero UI emojis or dingbats anywhere.
 */

export type Language = "en" | "vi";

export interface TranslationBundle {
  brandTitle: string;
  brandSubtitle: string;
  badgeVersion: string;
  runtimeDeterministic: string;
  runtimeLive: string;
  masthead: {
    depth: string;
    sofar: string;
    swath: string;
    signalExcess: string;
    modePelagic: string;
    modeBackscatter: string;
    docsLauncher: string;
  };
  cameras: {
    trench: string;
    auvChase: string;
    chimney: string;
    sofarProfile: string;
    reset: string;
    pause: string;
    resume: string;
  };
  sites: {
    MARIANA_HYDROTHERMAL: string;
    MID_ATLANTIC_RIDGE: string;
    SUBMARINE_CANYON: string;
  };
  provincesShort: {
    PACIFIC_TEMPERATE: string;
    NORTH_ATLANTIC_DEEP: string;
    EQUATORIAL_TRENCH: string;
    POLAR_ARCTIC_DUCT: string;
  };
  provincesFull: {
    PACIFIC_TEMPERATE: string;
    NORTH_ATLANTIC_DEEP: string;
    EQUATORIAL_TRENCH: string;
    POLAR_ARCTIC_DUCT: string;
  };
  spreading: {
    SPHERICAL: string;
    DUCTED: string;
  };
  rail: {
    missionControl: string;
    collapseRail: string;
    expandRail: string;
    siteLabel: string;
    provinceLabel: string;
    clickModeLabel: string;
    modeBeacon: string;
    modeSource: string;
    modeInspect: string;
    overlaysLabel: string;
    ovSwath: string;
    ovContours: string;
    ovSofar: string;
    ovShadow: string;
    auvParamsLabel: string;
    altitude: string;
    swathAngle: string;
    frequency: string;
    speed: string;
    beaconTitle: string;
    presetHit: string;
    presetShadow: string;
    verdictHit: string;
    verdictDirect: string;
    verdictShadow: string;
    missLabel: string;
    arrivalLabel: string;
  };
  stage: {
    ariaLabel: string;
    clickHintBeacon: string;
    clickHintSource: string;
    clickHintInspect: string;
    legendTrench: string;
    legendVent: string;
    legendSwath: string;
    legendSofar: string;
    legendBeacon: string;
    fallbackTitle: string;
    fallbackNote: string;
  };
  dock: {
    surveyScrubber: string;
    coverage: string;
    pingRate: string;
    endurance: string;
    printReport: string;
    openWorkbench: string;
    closeWorkbench: string;
  };
  drawer: {
    tabSofar: string;
    tabBudget: string;
    tabProvinces: string;
    tabExport: string;
    close: string;
    sofarTitle: string;
    sofarSubtitle: string;
    munkToggle: string;
    munkRmsLabel: string;
    sourceDepth: string;
    fanAngle: string;
    maxRange: string;
    surfaceTemp: string;
    mixedLayer: string;
    snapSofar: string;
    triggerShadow: string;
    kpiSofarAxis: string;
    kpiMinSpeed: string;
    kpiTrapped: string;
    kpiSnellDrift: string;
    sspChartTitle: string;
    rayChartTitle: string;
    shadowDetected: string;
    shadowClear: string;
    budgetTitle: string;
    budgetSubtitle: string;
    statusDetected: string;
    statusLost: string;
    sourceLevel: string;
    targetStrength: string;
    targetRange: string;
    seaState: string;
    directivity: string;
    threshold: string;
    spreadingMode: string;
    kpiThorp: string;
    kpiMaxRange: string;
    kpiSnr: string;
    kpiSe: string;
    snrChartTitle: string;
    freqChartTitle: string;
    provincesTitle: string;
    provincesSubtitle: string;
    colProvince: string;
    colAxis: string;
    colMinC: string;
    colTrapped: string;
    colShadow: string;
    colMunkRms: string;
    activeTag: string;
    applyBtn: string;
    exportTitle: string;
    exportSubtitle: string;
    crossTrackTitle: string;
    rasterTitle: string;
    gridSize: string;
    extent: string;
    overlap: string;
    battery: string;
    btnXyz: string;
    btnGeojson: string;
    btnGeotiff: string;
    btnPdf: string;
    btnCopy: string;
    copied: string;
  };
  report: {
    title: string;
    subtitle: string;
    secSite: string;
    secSofar: string;
    secBudget: string;
    secBeacon: string;
    closePrint: string;
    triggerPrint: string;
  };
  shortcuts: {
    fpsLabel: string;
    title: string;
    tabs: string;
    playPause: string;
    resetCam: string;
    language: string;
    lighting: string;
    guidedTour: string;
    toggleAudio: string;
    toggleLegend: string;
    close: string;
  };
  activity: {
    groupLabel: string;
    autoCycle: string;
    phaseSubDive: string;
    phaseMultibeam: string;
    phaseBioContact: string;
    phaseSeabedLock: string;
    statusSubDive: string;
    statusMultibeam: string;
    statusBioContact: string;
    statusSeabedLock: string;
  };
  cinema: {
    tourPill: string;
    tourAria: string;
    soundOff: string;
    soundOn: string;
    soundAria: string;
    stopBenthicLander: string;
    stopAuvSwath: string;
    stopMantaBio: string;
    stopBlackSmokers: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationBundle> = {
  en: {
    brandTitle: "ECHO SONAR",
    brandSubtitle: "Abyssal SOFAR Ray-Tracing & Multibeam Hydrography Theater",
    badgeVersion: "v4.0 A3",
    runtimeDeterministic: "DETERMINISTIC TWIN",
    runtimeLive: "LIVE API",
    masthead: {
      depth: "DEPTH",
      sofar: "SOFAR",
      swath: "SWATH",
      signalExcess: "SE",
      modePelagic: "Pelagic",
      modeBackscatter: "Backscatter",
      docsLauncher: "Docs & Tech",
    },
    cameras: {
      trench: "Trench",
      auvChase: "AUV Chase",
      chimney: "Chimney",
      sofarProfile: "SOFAR Side",
      reset: "Reset",
      pause: "Pause",
      resume: "Scan",
    },
    sites: {
      MARIANA_HYDROTHERMAL: "Mariana Trench & Black Smokers",
      MID_ATLANTIC_RIDGE: "Mid-Atlantic Axial Rift Ridge",
      SUBMARINE_CANYON: "Abyssal Turbidity Canyon",
    },
    provincesShort: {
      PACIFIC_TEMPERATE: "Pacific",
      NORTH_ATLANTIC_DEEP: "N. Atlantic",
      EQUATORIAL_TRENCH: "Equatorial",
      POLAR_ARCTIC_DUCT: "Arctic",
    },
    provincesFull: {
      PACIFIC_TEMPERATE: "Pacific Temperate (SOFAR ~1,023m)",
      NORTH_ATLANTIC_DEEP: "North Atlantic Deep (Med Outflow)",
      EQUATORIAL_TRENCH: "Equatorial Trench (Sharp Thermocline)",
      POLAR_ARCTIC_DUCT: "Polar Arctic (Surface Half-Channel)",
    },
    spreading: {
      SPHERICAL: "Spherical 20 log10(r)",
      DUCTED: "Ducted Cylindrical",
    },
    rail: {
      missionControl: "Mission Control",
      collapseRail: "Hide Rail",
      expandRail: "Controls",
      siteLabel: "Bathymetric Site",
      provinceLabel: "Ocean Province",
      clickModeLabel: "3D Click Placement",
      modeBeacon: "Beacon",
      modeSource: "Source",
      modeInspect: "Inspect",
      overlaysLabel: "Acoustic Layers",
      ovSwath: "MBES Swath",
      ovContours: "Contours",
      ovSofar: "SOFAR Rays",
      ovShadow: "Shadow Mask",
      auvParamsLabel: "AUV & MBES Rig",
      altitude: "Altitude H",
      swathAngle: "Swath Sector",
      frequency: "Carrier Freq",
      speed: "Surge Speed",
      beaconTitle: "Beacon Verdict",
      presetHit: "SOFAR Hit",
      presetShadow: "Shadow",
      verdictHit: "SOFAR DUCT HIT",
      verdictDirect: "RAY BOUNCE HIT",
      verdictShadow: "SHADOW ZONE",
      missLabel: "Ray Miss",
      arrivalLabel: "Arrival",
    },
    stage: {
      ariaLabel: "3D Mariana Abyssal Trench, Multibeam AUV Swath and SOFAR Ray Theater",
      clickHintBeacon: "Click seabed or water column to deploy Target Beacon",
      clickHintSource: "Click water column to relocate SOFAR acoustic source",
      clickHintInspect: "Click AUV, Wingman, Lander, Squid, Manta, Smoker, or Beacon to inspect",
      legendTrench: "Abyssal Basalt",
      legendVent: "Black Smoker 380C",
      legendSwath: "128-Beam MBES",
      legendSofar: "SOFAR RK4 Rays",
      legendBeacon: "Target Beacon",
      fallbackTitle: "2D Bathymetric Cross-Section Fallback",
      fallbackNote: "WebGL unavailable; showing analytical bathymetry profile.",
    },
    dock: {
      surveyScrubber: "Survey Leg",
      coverage: "Coverage",
      pingRate: "Ping",
      endurance: "Battery",
      printReport: "A4 PDF",
      openWorkbench: "Physics Lab",
      closeWorkbench: "Close Lab",
    },
    drawer: {
      tabSofar: "SOFAR",
      tabBudget: "Budget",
      tabProvinces: "4 Provs",
      tabExport: "Export",
      close: "Close",
      sofarTitle: "Mackenzie (1981) + Munk (1974) SSP & RK4 Rays",
      sofarSubtitle: "Live Snell waveguide refraction & target beacon intercept",
      munkToggle: "Munk Benchmark Overlay",
      munkRmsLabel: "Munk RMS",
      sourceDepth: "Source Depth",
      fanAngle: "Launch Fan",
      maxRange: "Max Range",
      surfaceTemp: "Surface Temp",
      mixedLayer: "Mixed Layer",
      snapSofar: "Snap SOFAR",
      triggerShadow: "Shadow Preset",
      kpiSofarAxis: "SOFAR AXIS",
      kpiMinSpeed: "MIN SPEED",
      kpiTrapped: "TRAPPED",
      kpiSnellDrift: "SNELL DRIFT",
      sspChartTitle: "Sound Speed Profile c(z) vs Munk",
      rayChartTitle: "RK4 Snell Ray Cross-Section",
      shadowDetected: "SHADOW ZONE",
      shadowClear: "CLEAR",
      budgetTitle: "Urick Active Sonar Equation & Thorp (1967)",
      budgetSubtitle: "SE = SL - 2*TL(r,f) + TS - (NL - DI) - DT",
      statusDetected: "DETECTED (SE >= 0)",
      statusLost: "BELOW DT (SE < 0)",
      sourceLevel: "Source Level SL",
      targetStrength: "Target Strength TS",
      targetRange: "Slant Range",
      seaState: "Sea State",
      directivity: "Directivity DI",
      threshold: "Threshold DT",
      spreadingMode: "Spreading Law",
      kpiThorp: "THORP ALPHA",
      kpiMaxRange: "MAX RANGE",
      kpiSnr: "SNR",
      kpiSe: "SIGNAL EXCESS",
      snrChartTitle: "SNR vs Slant Range",
      freqChartTitle: "Thorp Attenuation & Range (12-400 kHz)",
      provincesTitle: "4-Ocean-Province SOFAR Comparator",
      provincesSubtitle: "Click any province to live-retrace the 3D pelagic waveguide",
      colProvince: "Province",
      colAxis: "Axis",
      colMinC: "Min c",
      colTrapped: "Trapped",
      colShadow: "Shadow",
      colMunkRms: "Munk RMS",
      activeTag: "ACTIVE",
      applyBtn: "Load",
      exportTitle: "AUV Swath Profile & Hydrographic Deliverables",
      exportSubtitle: "Cross-track bathymetry, lawnmower grid, XYZ, GeoJSON & A4 PDF",
      crossTrackTitle: "33-Beam Cross-Track Seabed Profile",
      rasterTitle: "WGS84 Elevation Raster & Lawnmower Legs",
      gridSize: "Grid Res",
      extent: "Corridor",
      overlap: "Overlap",
      battery: "Battery",
      btnXyz: "XYZ CSV",
      btnGeojson: "GeoJSON",
      btnGeotiff: "GeoTIFF",
      btnPdf: "A4 PDF",
      btnCopy: "Copy JSON",
      copied: "Copied",
    },
    report: {
      title: "ECHO SONAR v4.0 — HYDROGRAPHIC SURVEY REPORT",
      subtitle: "Mackenzie (1981) | Munk (1974) | RK4 Snell SOFAR | Thorp (1967) | MBES",
      secSite: "1. Bathymetric Site & AUV Multibeam Configuration",
      secSofar: "2. Sound Speed Profile & SOFAR Waveguide Summary",
      secBudget: "3. Active Monostatic Sonar Link Budget (Urick)",
      secBeacon: "4. Deployed Target Beacon Acoustic Verdict",
      closePrint: "Close",
      triggerPrint: "Print / Save PDF",
    },
    shortcuts: {
      fpsLabel: "FRAME TELEMETRY",
      title: "Studio Shortcuts",
      tabs: "Open Lab Drawer (1-4)",
      playPause: "Play / Pause AUV Survey",
      resetCam: "Reset 3D Camera",
      language: "Toggle EN / VI",
      lighting: "Toggle Pelagic / Backscatter",
      guidedTour: "Toggle 4-Stop Camera Tour",
      toggleAudio: "Toggle Abyssal Sonar Audio",
      toggleLegend: "Toggle Shortcuts",
      close: "Close",
    },
    activity: {
      groupLabel: "Abyssal Activity Choreography",
      autoCycle: "Auto",
      phaseSubDive: "01 Dual-AUV Deploy",
      phaseMultibeam: "02 Multibeam Ping",
      phaseBioContact: "03 Bio Contact",
      phaseSeabedLock: "04 Seabed Lock",
      statusSubDive: "01 Dual-AUV Deploy — Benthic acoustic lander tripod & dual HUGIN-6000 formation",
      statusMultibeam: "02 Multibeam Ping — Synchronized dual-AUV 128-beam swath & lander hydrophones",
      statusBioContact: "03 Bio Contact — Bioluminescent manta ray, giant squid & lanternfish swath echo",
      statusSeabedLock: "04 Seabed Lock — Lander sediment corer, emerald beacon lock & vent plume surge",
    },
    cinema: {
      tourPill: "Tour",
      tourAria: "Toggle 4-stop guided cinematic camera tour",
      soundOff: "Sound: OFF",
      soundOn: "Sound: ON",
      soundAria: "Toggle procedural abyssal submarine and sonar audio foley",
      stopBenthicLander: "Tour 1/4 — Autonomous Benthic Lander & Dual-AUV Formation",
      stopAuvSwath: "Tour 2/4 — Dual HUGIN-6000 AUV 128-Beam Sonar Swath",
      stopMantaBio: "Tour 3/4 — Bioluminescent Manta Ray, Giant Squid & Lanternfish",
      stopBlackSmokers: "Tour 4/4 — Hydrothermal Black Smokers & Sediment Core Lock",
    },
  },
  vi: {
    brandTitle: "ECHO SONAR",
    brandSubtitle: "Mô Phỏng Kênh Âm SOFAR & Khảo Sát Đa Tia Biển Sâu",
    badgeVersion: "v4.0 A3",
    runtimeDeterministic: "BẢN SAO TẤT ĐỊNH",
    runtimeLive: "API TRỰC TIẾP",
    masthead: {
      depth: "ĐỘ SÂU",
      sofar: "SOFAR",
      swath: "DẢI QUÉT",
      signalExcess: "DƯ SE",
      modePelagic: "Biển Sâu",
      modeBackscatter: "Tán Xạ",
      docsLauncher: "Tài Liệu",
    },
    cameras: {
      trench: "Vực Sâu",
      auvChase: "Theo AUV",
      chimney: "Ống Khói",
      sofarProfile: "Mặt Cắt",
      reset: "Đặt Lại",
      pause: "Tạm Dừng",
      resume: "Quét",
    },
    sites: {
      MARIANA_HYDROTHERMAL: "Vực Mariana & Ống Khói Đen",
      MID_ATLANTIC_RIDGE: "Sống Núi Giữa Đại Tây Dương",
      SUBMARINE_CANYON: "Hẻm Núi Ngầm Biển Sâu",
    },
    provincesShort: {
      PACIFIC_TEMPERATE: "T.B. Dương",
      NORTH_ATLANTIC_DEEP: "B. Đại Tây",
      EQUATORIAL_TRENCH: "Xích Đạo",
      POLAR_ARCTIC_DUCT: "Bắc Cực",
    },
    provincesFull: {
      PACIFIC_TEMPERATE: "Thái Bình Dương Ôn Đới (SOFAR ~1.023m)",
      NORTH_ATLANTIC_DEEP: "Bắc Đại Tây Dương Sâu (Địa Trung Hải)",
      EQUATORIAL_TRENCH: "Vực Xích Đạo (Lớp Nhiệt Dốc Mạnh)",
      POLAR_ARCTIC_DUCT: "Bắc Cực Lạnh (Kênh Dẫn Mặt Nước)",
    },
    spreading: {
      SPHERICAL: "Lan Truyền Cầu 20 log10(r)",
      DUCTED: "Kênh Ống Trụ Dẫn Sóng",
    },
    rail: {
      missionControl: "Điều Khiển",
      collapseRail: "Ẩn Cột",
      expandRail: "Điều Khiển",
      siteLabel: "Khu Vực Địa Hình",
      provinceLabel: "Vùng Hải Dương",
      clickModeLabel: "Chạm 3D Triển Khai",
      modeBeacon: "Phao Đích",
      modeSource: "Nguồn Âm",
      modeInspect: "Xem 3D",
      overlaysLabel: "Lớp Hiển Thị 3D",
      ovSwath: "Quét MBES",
      ovContours: "Đồng Mức",
      ovSofar: "Tia SOFAR",
      ovShadow: "Bóng Âm",
      auvParamsLabel: "Cấu Hình AUV",
      altitude: "Độ Cao H",
      swathAngle: "Góc Quét",
      frequency: "Tần Số",
      speed: "Vận Tốc",
      beaconTitle: "Phao Đích",
      presetHit: "Trúng SOFAR",
      presetShadow: "Bóng Âm",
      verdictHit: "TRÚNG KÊNH SOFAR",
      verdictDirect: "TRÚNG TIA PHẢN XẠ",
      verdictShadow: "VÙNG BÓNG ÂM",
      missLabel: "Độ Lệch",
      arrivalLabel: "Truyền Âm",
    },
    stage: {
      ariaLabel: "Không gian 3D Vực Mariana, Quét Đa Tia AUV và Kênh Âm SOFAR",
      clickHintBeacon: "Nhấp đáy biển hoặc cột nước để thả Phao Đích Thủy Âm",
      clickHintSource: "Nhấp cột nước để dời độ sâu Nguồn Phát SOFAR",
      clickHintInspect: "Nhấp AUV, Trạm Đáy, Mực, Manta, Ống Khói hoặc Phao để xem chi tiết",
      legendTrench: "Đáy Bazan",
      legendVent: "Ống Khói 380C",
      legendSwath: "Quét 128 Tia",
      legendSofar: "Tia RK4 SOFAR",
      legendBeacon: "Phao Đích",
      fallbackTitle: "Mặt Cắt Địa Hình 2D Dự Phòng",
      fallbackNote: "WebGL không khả dụng; hiển thị mặt cắt độ sâu phân tích.",
    },
    dock: {
      surveyScrubber: "Tiến Độ",
      coverage: "Độ Phủ",
      pingRate: "Nhịp Ping",
      endurance: "Pin AUV",
      printReport: "Báo Cáo",
      openWorkbench: "Phân Tích",
      closeWorkbench: "Đóng",
    },
    drawer: {
      tabSofar: "SOFAR",
      tabBudget: "Sonar",
      tabProvinces: "4 Vùng",
      tabExport: "Xuất",
      close: "Đóng",
      sofarTitle: "Hồ Sơ Mackenzie (1981) + Munk (1974) & Tia RK4",
      sofarSubtitle: "Khúc xạ Snell trực tiếp & kiểm tra đánh chặn phao đích",
      munkToggle: "Chồng Đường Chuẩn Munk",
      munkRmsLabel: "Lệch Munk",
      sourceDepth: "Độ Sâu Nguồn",
      fanAngle: "Góc Chùm Tia",
      maxRange: "Tầm Ngang",
      surfaceTemp: "Nhiệt Mặt",
      mixedLayer: "Lớp Xáo Trộn",
      snapSofar: "Trục SOFAR",
      triggerShadow: "Mẫu Bóng Âm",
      kpiSofarAxis: "TRỤC SOFAR",
      kpiMinSpeed: "TỐC ĐỘ MIN",
      kpiTrapped: "BẪY KÊNH",
      kpiSnellDrift: "SAI SỐ SNELL",
      sspChartTitle: "Vận Tốc Âm c(z) So Với Munk",
      rayChartTitle: "Mặt Cắt Tia Âm Snell RK4",
      shadowDetected: "VÙNG BÓNG ÂM",
      shadowClear: "THÔNG SUỐT",
      budgetTitle: "Phương Trình Sonar Urick & Hấp Thụ Thorp",
      budgetSubtitle: "SE = SL - 2*TL(r,f) + TS - (NL - DI) - DT",
      statusDetected: "PHÁT HIỆN (SE >= 0)",
      statusLost: "DƯỚI NGƯỠNG (SE < 0)",
      sourceLevel: "Nguồn Phát SL",
      targetStrength: "Mục Tiêu TS",
      targetRange: "Cự Ly Xiên",
      seaState: "Cấp Sóng",
      directivity: "Định Hướng DI",
      threshold: "Ngưỡng DT",
      spreadingMode: "Lan Truyền",
      kpiThorp: "THORP ALPHA",
      kpiMaxRange: "TẦM TỐI ĐA",
      kpiSnr: "TỶ SỐ SNR",
      kpiSe: "DƯ TÍN HIỆU",
      snrChartTitle: "SNR Theo Cự Ly Xiên",
      freqChartTitle: "Hấp Thụ Thorp & Tầm Xa (12-400 kHz)",
      provincesTitle: "So Sánh 4 Vùng Hải Dương Học",
      provincesSubtitle: "Nhấp chọn vùng để dò lại toàn bộ chùm tia SOFAR 3D",
      colProvince: "Vùng Biển",
      colAxis: "Trục",
      colMinC: "c Min",
      colTrapped: "Bẫy Tia",
      colShadow: "Bóng Âm",
      colMunkRms: "RMS Munk",
      activeTag: "ĐANG CHỌN",
      applyBtn: "Nạp",
      exportTitle: "Mặt Cắt AUV & Xuất Dữ Liệu Thủy Văn",
      exportSubtitle: "Mặt cắt 33 tia, lưới WGS84, XYZ, GeoJSON & Báo Cáo A4",
      crossTrackTitle: "Mặt Cắt Ngang 33 Tia Đáy Biển",
      rasterTitle: "Lưới Độ Sâu WGS84 & Tuyến Quét",
      gridSize: "Lưới Độ Sâu",
      extent: "Ô Khảo Sát",
      overlap: "Chồng Lấn",
      battery: "Pin AUV",
      btnXyz: "XYZ CSV",
      btnGeojson: "GeoJSON",
      btnGeotiff: "GeoTIFF",
      btnPdf: "In A4",
      btnCopy: "Sao Chép",
      copied: "Đã Chép",
    },
    report: {
      title: "ECHO SONAR v4.0 — BÁO CÁO KHẢO SÁT THỦY VĂN BIỂN SÂU",
      subtitle: "Mackenzie (1981) | Munk (1974) | Snell RK4 SOFAR | Thorp (1967) | MBES",
      secSite: "1. Khu Vực Địa Hình & Cấu Hình Quét Đa Tia AUV",
      secSofar: "2. Hồ Sơ Vận Tốc Âm & Kênh Dẫn Sóng SOFAR",
      secBudget: "3. Ngân Sách Tuyến Sonar Chủ Động (Urick)",
      secBeacon: "4. Kết Quả Đánh Giá Phao Đích Thủy Âm",
      closePrint: "Đóng",
      triggerPrint: "In / Lưu PDF",
    },
    shortcuts: {
      fpsLabel: "NHỊP KHUNG HÌNH",
      title: "Phím Tắt Studio",
      tabs: "Mở Ngăn Phân Tích (1-4)",
      playPause: "Chạy / Dừng Quét AUV",
      resetCam: "Đặt Lại Góc Nhìn 3D",
      language: "Đổi Ngôn Ngữ EN / VI",
      lighting: "Đổi Biển Sâu / Tán Xạ",
      guidedTour: "Bật / Tắt Tour 4 Điểm 3D",
      toggleAudio: "Bật / Tắt Âm Thanh Sonar",
      toggleLegend: "Ẩn / Hiện Phím Tắt",
      close: "Đóng",
    },
    activity: {
      groupLabel: "Biên Đạo Hoạt Động Biển Sâu",
      autoCycle: "Tự Động",
      phaseSubDive: "01 AUV Kép & Trạm Đáy",
      phaseMultibeam: "02 Quét Sonar Đa Tia",
      phaseBioContact: "03 Sinh Vật Biển Sâu",
      phaseSeabedLock: "04 Khóa Đáy Đại Dương",
      statusSubDive: "01 AUV Kép & Trạm Đáy — Trạm đáy thủy âm ba chân & đội hình đôi HUGIN-6000",
      statusMultibeam: "02 Quét Sonar Đa Tia — Quét đồng bộ 128 tia hai tàu AUV & dàn thủy âm trạm đáy",
      statusBioContact: "03 Sinh Vật Biển Sâu — Cá đuối Manta, mực khổng lồ & đàn cá đèn lồng phát sáng",
      statusSeabedLock: "04 Khóa Đáy Đại Dương — Cần lấy lõi trầm tích, khóa phao ngọc lục bảo & ống khói đen",
    },
    cinema: {
      tourPill: "Tour",
      tourAria: "Bật hoặc tắt hành trình máy quay 4 điểm biển sâu",
      soundOff: "Âm: TẮT",
      soundOn: "Âm: BẬT",
      soundAria: "Bật hoặc tắt âm thanh tàu ngầm và xung sonar biển sâu",
      stopBenthicLander: "Tour 1/4 — Trạm Đáy Thủy Âm Tự Hành & Đội Hình Đôi AUV",
      stopAuvSwath: "Tour 2/4 — Đội Hình Đôi HUGIN-6000 & Dải Quét 128 Tia",
      stopMantaBio: "Tour 3/4 — Cá Đuối Manta, Mực Khổng Lồ & Đàn Cá Đèn Lồng",
      stopBlackSmokers: "Tour 4/4 — Ống Khói Đen Thủy Nhiệt 380C & Lấy Lõi Đáy Vực",
    },
  },
};
