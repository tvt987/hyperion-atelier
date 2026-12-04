/**
 * Full EN / VI bilingual dictionary for Echo Sonar v3.0.
 * Zero emojis anywhere in UI text.
 */

export type Language = "en" | "vi";

export interface TranslationBundle {
  brandTitle: string;
  brandSubtitle: string;
  badgeVersion: string;
  telemetryDepthLabel: string;
  telemetrySofarLabel: string;
  telemetryFreqLabel: string;
  telemetryEngineLabel: string;
  tabs: {
    swath3d: string;
    sofarRays: string;
    sonarBudget: string;
    missionExport: string;
  };
  cameras: {
    trench: string;
    auvChase: string;
    topDown: string;
    pause: string;
    resume: string;
  };
  sites: {
    MARIANA_HYDROTHERMAL: string;
    MID_ATLANTIC_RIDGE: string;
    SUBMARINE_CANYON: string;
  };
  provinces: {
    PACIFIC_TEMPERATE: string;
    NORTH_ATLANTIC_DEEP: string;
    EQUATORIAL_TRENCH: string;
    POLAR_ARCTIC_DUCT: string;
  };
  spreading: {
    SPHERICAL: string;
    DUCTED: string;
  };
  tab1: {
    viewportTitle: string;
    viewportSubtitle: string;
    legendTrench: string;
    legendSeamount: string;
    legendSwath: string;
    legendSofar: string;
    controlsTitle: string;
    siteLabel: string;
    altitudeLabel: string;
    swathAngleLabel: string;
    frequencyLabel: string;
    auvSpeedLabel: string;
    kpiSwathWidth: string;
    kpiResolution: string;
    kpiPingRate: string;
    kpiCoverageRate: string;
    profileTitle: string;
    profileSubtitle: string;
    nadirTag: string;
    outerTag: string;
    fallbackTitle: string;
    fallbackNote: string;
  };
  tab2: {
    controlsTitle: string;
    provinceLabel: string;
    sourceDepthLabel: string;
    fanAngleLabel: string;
    maxRangeLabel: string;
    surfaceTempLabel: string;
    mixedLayerLabel: string;
    presetSofarAxis: string;
    presetShadowZone: string;
    sspChartTitle: string;
    sspChartSubtitle: string;
    rayChartTitle: string;
    rayChartSubtitle: string;
    kpiSofarDepth: string;
    kpiMinSpeed: string;
    kpiTrappedRatio: string;
    kpiShadowZone: string;
    kpiSnellDrift: string;
    shadowDetected: string;
    shadowClear: string;
    raySofar: string;
    raySurface: string;
    rayConvergence: string;
    rayBottom: string;
    axisSoundSpeed: string;
    axisDepth: string;
    axisRange: string;
  };
  tab3: {
    equationTitle: string;
    equationSubtitle: string;
    controlsTitle: string;
    frequencyLabel: string;
    sourceLevelLabel: string;
    targetStrengthLabel: string;
    seaStateLabel: string;
    directivityLabel: string;
    thresholdLabel: string;
    targetRangeLabel: string;
    spreadingLabel: string;
    statusDetected: string;
    statusLost: string;
    kpiAbsorption: string;
    kpiMaxRange: string;
    kpiSnr: string;
    kpiSignalExcess: string;
    snrChartTitle: string;
    snrChartSubtitle: string;
    freqChartTitle: string;
    freqChartSubtitle: string;
    axisRangeM: string;
    axisSnrDb: string;
    axisFreqKhz: string;
    axisAbsDbKm: string;
    thresholdLine: string;
  };
  tab4: {
    plannerTitle: string;
    plannerSubtitle: string;
    gridSizeLabel: string;
    extentLabel: string;
    overlapLabel: string;
    batteryLabel: string;
    kpiEndurance: string;
    kpiMaxArea: string;
    kpiRelief: string;
    kpiSoundings: string;
    mapTitle: string;
    mapSubtitle: string;
    exportTitle: string;
    btnDownloadGeotiffJson: string;
    btnDownloadXyz: string;
    btnDownloadGeojson: string;
    btnCopyJson: string;
    copiedNotice: string;
    geotiffTab: string;
    xyzTab: string;
    trackLinesLabel: string;
    crsLabel: string;
    pixelSizeLabel: string;
    datumLabel: string;
  };
  footer: {
    physicsNote: string;
    securityNote: string;
  };
  shortcuts: {
    fpsLabel: string;
    title: string;
    tabs: string;
    playPause: string;
    resetCam: string;
    language: string;
    toggleLegend: string;
    close: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationBundle> = {
  en: {
    brandTitle: "ECHO SONAR",
    brandSubtitle: "Deep-Sea Multibeam Bathymetry, SOFAR Waveguide & AUV Survey Twin",
    badgeVersion: "v3.0 ACOUSTICS TWIN",
    telemetryDepthLabel: "TRENCH DEPTH",
    telemetrySofarLabel: "SOFAR AXIS",
    telemetryFreqLabel: "MBES CARRIER",
    telemetryEngineLabel: "MACKENZIE + RK4",
    tabs: {
      swath3d: "01 3D Bathymetric Swath",
      sofarRays: "02 SOFAR Acoustic Rays",
      sonarBudget: "03 Sonar Budget & SNR",
      missionExport: "04 AUV Mission & Export",
    },
    cameras: {
      trench: "TRENCH",
      auvChase: "AUV CHASE",
      topDown: "TOP-DOWN",
      pause: "PAUSE SCAN",
      resume: "RESUME SCAN",
    },
    sites: {
      MARIANA_HYDROTHERMAL: "Mariana Trench & Hydrothermal Seamount",
      MID_ATLANTIC_RIDGE: "Mid-Atlantic Axial Rift Ridge",
      SUBMARINE_CANYON: "Abyssal Turbidity Submarine Canyon",
    },
    provinces: {
      PACIFIC_TEMPERATE: "Pacific Temperate (SOFAR ~1,000m)",
      NORTH_ATLANTIC_DEEP: "North Atlantic Deep (Med Outflow)",
      EQUATORIAL_TRENCH: "Equatorial Trench (Sharp Thermocline)",
      POLAR_ARCTIC_DUCT: "Polar Arctic (Surface Half-Channel)",
    },
    spreading: {
      SPHERICAL: "Spherical 20 log10(r)",
      DUCTED: "Ducted Cylindrical Transition",
    },
    tab1: {
      viewportTitle: "3D Abyssal Bathymetry & Live Multibeam AUV Swath",
      viewportSubtitle:
        "Drag to orbit, scroll to zoom. Hovering AUV projects live cyan MBES fan across trench/seamount with pelagic SOFAR rays overhead.",
      legendTrench: "Abyssal Trench",
      legendSeamount: "Hydrothermal Ridge",
      legendSwath: "MBES Swath Fan",
      legendSofar: "SOFAR Acoustic Rays",
      controlsTitle: "AUV Multibeam Parameters",
      siteLabel: "Bathymetric Survey Site",
      altitudeLabel: "AUV Altitude Above Seabed",
      swathAngleLabel: "Multibeam Swath Sector",
      frequencyLabel: "Carrier Frequency (Thorp)",
      auvSpeedLabel: "AUV Surge Velocity",
      kpiSwathWidth: "SWATH WIDTH",
      kpiResolution: "NADIR / OUTER FOOTPRINT",
      kpiPingRate: "MAX PING RATE",
      kpiCoverageRate: "AREA COVERAGE RATE",
      profileTitle: "Cross-Track Multibeam Bathymetry & Backscatter",
      profileSubtitle: "33 sampled beams across active AUV fan showing trench plunge and ridge crest",
      nadirTag: "NADIR",
      outerTag: "OUTER BEAM",
      fallbackTitle: "2D Bathymetric Contour Fallback",
      fallbackNote: "WebGL context unavailable; displaying high-contrast bathymetric cross-section.",
    },
    tab2: {
      controlsTitle: "Oceanographic SSP & Ray-Tracer Controls",
      provinceLabel: "Oceanographic Province",
      sourceDepthLabel: "Acoustic Source Depth",
      fanAngleLabel: "Launch Fan Half-Angle",
      maxRangeLabel: "Horizontal Propagation Range",
      surfaceTempLabel: "Surface Temperature Override",
      mixedLayerLabel: "Mixed Layer Depth",
      presetSofarAxis: "Snap to SOFAR Axis",
      presetShadowZone: "Trigger Shadow Zone",
      sspChartTitle: "Mackenzie (1981) Sound Speed Profile c(z)",
      sspChartSubtitle: "Thermocline velocity drop vs abyssal hydrostatic pressure recovery",
      rayChartTitle: "Snell's Law RK4 Acoustic Ray Cross-Section",
      rayChartSubtitle: "Waveguide ducting, convergence arcs, bottom reflections & acoustic shadow",
      kpiSofarDepth: "SOFAR AXIS DEPTH",
      kpiMinSpeed: "MINIMUM SPEED",
      kpiTrappedRatio: "SOFAR TRAPPED",
      kpiShadowZone: "SHADOW ZONE",
      kpiSnellDrift: "SNELL MAX DRIFT",
      shadowDetected: "SHADOW DETECTED",
      shadowClear: "NO SHADOW GAP",
      raySofar: "SOFAR Ducted",
      raySurface: "Surface Duct",
      rayConvergence: "Convergence Zone",
      rayBottom: "Bottom Bounce",
      axisSoundSpeed: "Sound Speed (m/s)",
      axisDepth: "Depth (m)",
      axisRange: "Range (km)",
    },
    tab3: {
      equationTitle: "Active Monostatic Sonar Equation (Urick)",
      equationSubtitle:
        "SL - 2*TL(r, f) + TS - (NL - DI) >= DT with Thorp (1967) absorption & Wenz ambient noise",
      controlsTitle: "Sonar Link Budget Parameters",
      frequencyLabel: "Sonar Carrier Frequency",
      sourceLevelLabel: "Source Level (SL)",
      targetStrengthLabel: "Target Strength (TS)",
      seaStateLabel: "Beaufort Sea State",
      directivityLabel: "Array Directivity Index (DI)",
      thresholdLabel: "Detection Threshold (DT)",
      targetRangeLabel: "Target Slant Range",
      spreadingLabel: "Geometric Spreading Law",
      statusDetected: "TARGET DETECTED (SE >= 0 dB)",
      statusLost: "BELOW THRESHOLD (SE < 0 dB)",
      kpiAbsorption: "THORP ABSORPTION",
      kpiMaxRange: "MAX DETECTION RANGE",
      kpiSnr: "RECEIVED SNR",
      kpiSignalExcess: "SIGNAL EXCESS",
      snrChartTitle: "Detection SNR vs Slant Range",
      snrChartSubtitle: "Two-way spherical/ducted loss + Thorp attenuation against detection threshold",
      freqChartTitle: "Thorp Absorption & Max Range (12-400 kHz)",
      freqChartSubtitle: "High-frequency resolution gain vs exponential seawater attenuation penalty",
      axisRangeM: "Range (m)",
      axisSnrDb: "SNR (dB)",
      axisFreqKhz: "Frequency (kHz)",
      axisAbsDbKm: "Absorption (dB/km)",
      thresholdLine: "Detection Threshold DT",
    },
    tab4: {
      plannerTitle: "AUV Survey Corridor & Hydrographic Export",
      plannerSubtitle: "Lawnmower line planner, cubic-drag endurance & GeoTIFF/XYZ bathymetry deliverables",
      gridSizeLabel: "Bathymetric Grid Resolution",
      extentLabel: "Survey Corridor Extent",
      overlapLabel: "Adjacent Swath Overlap",
      batteryLabel: "AUV Lithium Battery Pack",
      kpiEndurance: "AUV ENDURANCE",
      kpiMaxArea: "MAX SURVEY AREA",
      kpiRelief: "VERTICAL RELIEF",
      kpiSoundings: "GRID SOUNDINGS",
      mapTitle: "Bathymetric Elevation Raster & AUV Lawnmower Track",
      mapSubtitle: "WGS84 gridded depth contours with overlapping swath survey legs",
      exportTitle: "Hydrographic Data Deliverables",
      btnDownloadGeotiffJson: "Download GeoTIFF JSON",
      btnDownloadXyz: "Download ASCII XYZ",
      btnDownloadGeojson: "Download Track GeoJSON",
      btnCopyJson: "Copy JSON",
      copiedNotice: "Copied GeoTIFF payload to clipboard",
      geotiffTab: "GeoTIFF Metadata JSON",
      xyzTab: "ASCII XYZ Soundings",
      trackLinesLabel: "SURVEY LEGS",
      crsLabel: "CRS",
      pixelSizeLabel: "PIXEL SIZE",
      datumLabel: "VERTICAL DATUM",
    },
    footer: {
      physicsNote: "Physics: Mackenzie (1981) SSP | Snell RK4 | Thorp (1967) | Urick MBES",
      securityNote: "Zero-eval strict OWASP CSP | 100% client-side twin parity with FastAPI v3.0",
    },
    shortcuts: {
      fpsLabel: "FRAME TELEMETRY",
      title: "Studio Shortcuts",
      tabs: "Switch Acoustic Views",
      playPause: "Play / Pause AUV Scan",
      resetCam: "Reset 3D Camera",
      language: "Toggle EN / VI",
      toggleLegend: "Toggle Legend",
      close: "Close",
    },
  },
  vi: {
    brandTitle: "ECHO SONAR",
    brandSubtitle: "Mô Phỏng Đa Tia Đo Sâu 3D, Kênh Âm SOFAR & Khảo Sát AUV Biển Sâu",
    badgeVersion: "v3.0 BẢN SAO THỦY ÂM",
    telemetryDepthLabel: "ĐỘ SÂU RÃNH VỰC",
    telemetrySofarLabel: "TRỤC KÊNH SOFAR",
    telemetryFreqLabel: "TẦN SỐ MBES",
    telemetryEngineLabel: "MACKENZIE + RK4",
    tabs: {
      swath3d: "01 Quét Đa Tia 3D",
      sofarRays: "02 Tia Âm SOFAR",
      sonarBudget: "03 Ngân Sách Sonar & SNR",
      missionExport: "04 Nhiệm Vụ AUV & Xuất File",
    },
    cameras: {
      trench: "RÃNH VỰC",
      auvChase: "THEO AUV",
      topDown: "NHÌN THẲNG",
      pause: "TẠM DỪNG QUÉT",
      resume: "TIẾP TỤC QUÉT",
    },
    sites: {
      MARIANA_HYDROTHERMAL: "Vực Mariana & Núi Lửa Thủy Nhiệt",
      MID_ATLANTIC_RIDGE: "Sống Núi Giữa Đại Tây Dương",
      SUBMARINE_CANYON: "Hẻm Núi Ngầm Dòng Đục Biển Sâu",
    },
    provinces: {
      PACIFIC_TEMPERATE: "Thái Bình Dương Ôn Đới (SOFAR ~1.000m)",
      NORTH_ATLANTIC_DEEP: "Bắc Đại Tây Dương Sâu (Nước Địa Trung Hải)",
      EQUATORIAL_TRENCH: "Vực Xích Đạo (Lớp Nhiệt Dốc Mạnh)",
      POLAR_ARCTIC_DUCT: "Bắc Cực Lạnh (Kênh Dẫn Mặt Nước)",
    },
    spreading: {
      SPHERICAL: "Lan Truyền Cầu 20 log10(r)",
      DUCTED: "Chuyển Tiếp Ống Trụ Kênh Âm",
    },
    tab1: {
      viewportTitle: "Địa Hình Đáy Biển 3D & Dải Quét Đa Tia AUV Trực Tiếp",
      viewportSubtitle:
        "Kéo chuột để xoay, cuộn để thu phóng. AUV bay lượn chiếu chùm tia sonar xanh ngọc quét đáy vực cùng các tia SOFAR uốn cong phía trên.",
      legendTrench: "Vực Thẳm Sâu",
      legendSeamount: "Đỉnh Thủy Nhiệt",
      legendSwath: "Chùm Quét MBES",
      legendSofar: "Tia Âm SOFAR",
      controlsTitle: "Thông Số Sonar Đa Tia AUV",
      siteLabel: "Khu Vực Khảo Sát Địa Hình",
      altitudeLabel: "Độ Cao AUV Cách Đáy Biển",
      swathAngleLabel: "Góc Mở Dải Quét Đa Tia",
      frequencyLabel: "Tần Số Sóng Mang (Thorp)",
      auvSpeedLabel: "Vận Tốc Hành Trình AUV",
      kpiSwathWidth: "BỀ RỘNG DẢI QUÉT",
      kpiResolution: "ĐỘ PHÂN GIẢI TÂM / BIÊN",
      kpiPingRate: "TẦN SUẤT PING TỐI ĐA",
      kpiCoverageRate: "TỐC ĐỘ PHỦ DIỆN TÍCH",
      profileTitle: "Mặt Cắt Ngang Độ Sâu Đa Tia & Tán Xạ Ngược",
      profileSubtitle: "33 tia mẫu ngang qua chùm quét AUV hiển thị vực sâu và đỉnh núi ngầm",
      nadirTag: "CHÍNH TÂM",
      outerTag: "TIA BIÊN NGOÀI",
      fallbackTitle: "Chế Độ Dự Phòng Mặt Cắt Độ Sâu 2D",
      fallbackNote: "Không khởi tạo được WebGL; hiển thị mặt cắt địa hình độ tương phản cao.",
    },
    tab2: {
      controlsTitle: "Điều Khiển Vận Tốc Âm SSP & Dò Tia Snell",
      provinceLabel: "Vùng Hải Dương Học",
      sourceDepthLabel: "Độ Sâu Nguồn Phát Âm",
      fanAngleLabel: "Nửa Góc Quét Chùm Tia",
      maxRangeLabel: "Cự Ly Lan Truyền Ngang",
      surfaceTempLabel: "Nhiệt Độ Mặt Nước Tùy Chỉnh",
      mixedLayerLabel: "Độ Dày Lớp Xáo Trộn Mặt",
      presetSofarAxis: "Đặt Tại Trục SOFAR",
      presetShadowZone: "Kích Hoạt Vùng Bóng Âm",
      sspChartTitle: "Biểu Đồ Vận Tốc Âm Mackenzie (1981) c(z)",
      sspChartSubtitle: "Giảm vận tốc qua lớp nhiệt dốc và tăng trở lại theo áp suất thủy tĩnh",
      rayChartTitle: "Mặt Cắt Uốn Cong Tia Âm Snell RK4",
      rayChartSubtitle: "Dẫn sóng kênh SOFAR, cung hội tụ, phản xạ đáy và vùng bóng âm",
      kpiSofarDepth: "ĐỘ SÂU TRỤC SOFAR",
      kpiMinSpeed: "VẬN TỐC CỰC TIỂU",
      kpiTrappedRatio: "TỶ LỆ BẪY SOFAR",
      kpiShadowZone: "VÙNG BÓNG ÂM",
      kpiSnellDrift: "SAI SỐ BẤT BIẾN SNELL",
      shadowDetected: "CÓ VÙNG BÓNG ÂM",
      shadowClear: "KHÔNG CÓ VÙNG BÓNG",
      raySofar: "Dẫn Kênh SOFAR",
      raySurface: "Kênh Mặt Nước",
      rayConvergence: "Vùng Hội Tụ",
      rayBottom: "Phản Xạ Đáy",
      axisSoundSpeed: "Vận tốc âm (m/s)",
      axisDepth: "Độ sâu (m)",
      axisRange: "Cự ly (km)",
    },
    tab3: {
      equationTitle: "Phương Trình Sonar Chủ Động (Urick)",
      equationSubtitle:
        "SL - 2*TL(r, f) + TS - (NL - DI) >= DT với hấp thụ Thorp (1967) & nhiễu Wenz",
      controlsTitle: "Tham Số Ngân Sách Tuyến Sonar",
      frequencyLabel: "Tần Số Sóng Mang Sonar",
      sourceLevelLabel: "Mức Nguồn Phát (SL)",
      targetStrengthLabel: "Cường Độ Mục Tiêu (TS)",
      seaStateLabel: "Cấp Sóng Biển Beaufort",
      directivityLabel: "Chỉ Số Định Hướng Mảng (DI)",
      thresholdLabel: "Ngưỡng Phát Hiện (DT)",
      targetRangeLabel: "Cự Ly Xiên Đến Mục Tiêu",
      spreadingLabel: "Quy Luật Lan Truyền Hình Học",
      statusDetected: "PHÁT HIỆN MỤC TIÊU (SE >= 0 dB)",
      statusLost: "DƯỚI NGƯỠNG PHÁT HIỆN (SE < 0 dB)",
      kpiAbsorption: "HẤP THỤ THORP",
      kpiMaxRange: "TẦM PHÁT HIỆN TỐI ĐA",
      kpiSnr: "TỶ SỐ TÍN HIỆU / NHIỄU",
      kpiSignalExcess: "DƯ TÍN HIỆU (SE)",
      snrChartTitle: "SNR Phát Hiện Theo Cự Ly Xiên",
      snrChartSubtitle: "Suy hao hai chiều + hấp thụ Thorp so với ngưỡng phát hiện DT",
      freqChartTitle: "Hấp Thụ Thorp & Tầm Xa (12-400 kHz)",
      freqChartSubtitle: "Đánh đổi giữa độ phân giải cao và suy hao tần số cao trong nước biển",
      axisRangeM: "Cự ly (m)",
      axisSnrDb: "SNR (dB)",
      axisFreqKhz: "Tần số (kHz)",
      axisAbsDbKm: "Hấp thụ (dB/km)",
      thresholdLine: "Ngưỡng Phát Hiện DT",
    },
    tab4: {
      plannerTitle: "Hành Lang Khảo Sát AUV & Xuất Dữ Liệu Thủy Văn",
      plannerSubtitle:
        "Hoạch định tuyến quét song song, thời lượng pin lực cản bậc ba & xuất GeoTIFF/XYZ",
      gridSizeLabel: "Độ Phân Giải Lưới Độ Sâu",
      extentLabel: "Kích Thước Ô Khảo Sát",
      overlapLabel: "Tỷ Lệ Chồng Lấn Dải Quét",
      batteryLabel: "Dung Lượng Pin Lithium AUV",
      kpiEndurance: "THỜI LƯỢNG AUV",
      kpiMaxArea: "DIỆN TÍCH TỐI ĐA",
      kpiRelief: "CHÊNH CAO ĐỊA HÌNH",
      kpiSoundings: "TỔNG ĐIỂM ĐO SÂU",
      mapTitle: "Lưới Cao Độ Địa Hình Đáy & Tuyến Quét AUV",
      mapSubtitle: "Đường đồng mức độ sâu hệ WGS84 kèm tuyến quét song song chồng lấn",
      exportTitle: "Gói Dữ Liệu Thủy Văn Xuất Ra",
      btnDownloadGeotiffJson: "Tải GeoTIFF JSON",
      btnDownloadXyz: "Tải Điểm Mây XYZ",
      btnDownloadGeojson: "Tải Tuyến GeoJSON",
      btnCopyJson: "Sao Chép JSON",
      copiedNotice: "Đã sao chép dữ liệu GeoTIFF JSON",
      geotiffTab: "Metadata GeoTIFF JSON",
      xyzTab: "Bảng Điểm ASCII XYZ",
      trackLinesLabel: "SỐ TUYẾN QUÉT",
      crsLabel: "HỆ TỌA ĐỘ",
      pixelSizeLabel: "KÍCH THƯỚC PIXEL",
      datumLabel: "CHUẨN ĐỘ CAO",
    },
    footer: {
      physicsNote: "Vật lý: Mackenzie (1981) SSP | Snell RK4 | Thorp (1967) | Urick MBES",
      securityNote: "Chính sách OWASP CSP nghiêm ngặt (0 unsafe-eval) | Đồng bộ 1:1 với FastAPI v3.0",
    },
    shortcuts: {
      fpsLabel: "NHỊP KHUNG HÌNH",
      title: "Phím Tắt Studio",
      tabs: "Chuyển Thẻ Thủy Âm",
      playPause: "Chạy / Tạm Dừng Quét AUV",
      resetCam: "Đặt Lại Góc Nhìn 3D",
      language: "Đổi Ngôn Ngữ EN / VI",
      toggleLegend: "Ẩn / Hiện Bảng Phím",
      close: "Đóng",
    },
  },
};
