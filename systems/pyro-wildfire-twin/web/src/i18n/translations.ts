/** Complete EN / VI bilingual tactical dictionary for PyroTwin v3.0 (ZERO emojis). */

export type Locale = "en" | "vi";

export interface TranslationBundle {
  brandTitle: string;
  brandSubtitle: string;
  engineBadge: string;
  liveTwinStatus: string;
  extinguishedStatus: string;
  tab01: string;
  tab02: string;
  tab03: string;
  tab04: string;
  // Camera & 3D HUD
  camOverview: string;
  camRidge: string;
  camThermal: string;
  playSim: string;
  pauseSim: string;
  deployRetardant: string;
  recallRetardant: string;
  retardantActiveTag: string;
  retardantStandbyTag: string;
  webglFallbackTitle: string;
  webglFallbackSubtitle: string;
  sceneCaption: string;
  // KPI cards
  kpiRos: string;
  kpiByram: string;
  kpiFlame: string;
  kpiSpotting: string;
  kpiSaved: string;
  kpiContainment: string;
  // Controls panel
  controlsTitle: string;
  fuelModelLabel: string;
  windSpeedLabel: string;
  windAzimuthLabel: string;
  slopeLabel: string;
  moistureLabel: string;
  humidityLabel: string;
  durationLabel: string;
  dropDistanceLabel: string;
  coverageLevelLabel: string;
  baseDistanceLabel: string;
  presetRedFlag: string;
  presetSantaAna: string;
  presetTimberPrescribed: string;
  // Physics Tab
  physicsHeader: string;
  physicsSub: string;
  chartRosTitle: string;
  chartRosSubtitle: string;
  chartAreaTitle: string;
  chartAreaSubtitle: string;
  legendUncontained: string;
  legendContained: string;
  legendSavedBand: string;
  legendSlope0: string;
  legendSlope15: string;
  legendSlope30: string;
  legendLivePoint: string;
  intermediatesTitle: string;
  fuelMatrixTitle: string;
  colFuelModel: string;
  colLoad: string;
  colSav: string;
  colRos: string;
  colByram: string;
  colFlame: string;
  colClass: string;
  // Tanker Tab
  tankerHeader: string;
  tankerSub: string;
  strategyLabel: string;
  stratBalanced: string;
  stratVlatHeavy: string;
  stratRapidAttack: string;
  requiredLine: string;
  deployedLine: string;
  fireArrivalEta: string;
  firstDropEta: string;
  arrivalMargin: string;
  holdingProb: string;
  spottingBreach: string;
  totalRetardant: string;
  missionCost: string;
  coverageReqVsApplied: string;
  fleetManifestTitle: string;
  colAircraft: string;
  colRole: string;
  colSorties: string;
  colVolume: string;
  colLinePerDrop: string;
  colTotalLine: string;
  colEta: string;
  colCost: string;
  recommendationTitle: string;
  statusHoldingHigh: string;
  statusMarginal: string;
  statusBreachLikely: string;
  // Export Tab
  exportHeader: string;
  exportSub: string;
  incidentNameLabel: string;
  originCoordsLabel: string;
  nwcgEnvelopeTitle: string;
  capAlertTitle: string;
  capSeverity: string;
  capUrgency: string;
  capEvacRadius: string;
  tacticalMapTitle: string;
  tacticalMapSub: string;
  payloadTitle: string;
  copyGeoJson: string;
  copiedGeoJson: string;
  downloadGeoJson: string;
  downloadCap: string;
  shaParityLabel: string;
  // Suppression classes
  supDirectHand: string;
  supDozerSeat: string;
  supLatVlat: string;
  supExtremeCrown: string;
  // Footer
  footerLeft: string;
  footerRight: string;
  loadingModule: string;
  // Wave 9 VIP Pro Studio Shortcuts & Telemetry
  fpsLabel: string;
  shortcutsTitle: string;
  shortcutsHint: string;
  shortcutTabs: string;
  shortcutPlayPause: string;
  shortcutResetCam: string;
  shortcutLanguage: string;
  shortcutToggleLegend: string;
  shortcutClose: string;
}

export const TRANSLATIONS: Record<Locale, TranslationBundle> = {
  en: {
    brandTitle: "PYROTWIN",
    brandSubtitle: "Rothermel Wildfire Physics & 3D Terrain Command",
    engineBadge: "ROTHERMEL-1972 / V3.0",
    liveTwinStatus: "ACTIVE FRONT",
    extinguishedStatus: "EXTINGUISHED",
    tab01: "01 3D Terrain Twin",
    tab02: "02 Rothermel Physics",
    tab03: "03 Aerial Tanker Dispatch",
    tab04: "04 Containment & Export",
    camOverview: "OVERVIEW",
    camRidge: "RIDGE",
    camThermal: "THERMAL",
    playSim: "PLAY",
    pauseSim: "PAUSE",
    deployRetardant: "DEPLOY PHOS-CHEK DROP",
    recallRetardant: "RECALL RETARDANT LINE",
    retardantActiveTag: "CYAN CORRIDOR ACTIVE",
    retardantStandbyTag: "UNCONTAINED SPREAD",
    webglFallbackTitle: "Topographic Vector Telemetry Mode",
    webglFallbackSubtitle: "Hardware WebGL unavailable — rendering synchronized SVG canyon contour twin.",
    sceneCaption: "Drag to orbit canyon topography | Scroll to zoom | Live vertex thermal shading",
    kpiRos: "Rate of Spread",
    kpiByram: "Byram Intensity",
    kpiFlame: "Flame Length",
    kpiSpotting: "Ember Spotting",
    kpiSaved: "Hectares Saved",
    kpiContainment: "Barrier Hold Eff.",
    controlsTitle: "Tactical Environment Controls",
    fuelModelLabel: "Anderson Fuel Model",
    windSpeedLabel: "20-ft Wind Speed",
    windAzimuthLabel: "Wind Heading",
    slopeLabel: "Canyon Slope",
    moistureLabel: "Fine Fuel Moisture",
    humidityLabel: "Relative Humidity",
    durationLabel: "Spread Horizon",
    dropDistanceLabel: "Retardant Standoff",
    coverageLevelLabel: "Phos-Chek Level",
    baseDistanceLabel: "Air Tanker Base Dist.",
    presetRedFlag: "Red Flag Chaparral",
    presetSantaAna: "Santa Ana Blowup",
    presetTimberPrescribed: "Timber Understory",
    physicsHeader: "Rothermel (1972) Surface Spread Decomposition",
    physicsSub: "Exact Albini (1976) reaction velocity, wind-slope coupling, and Byram (1959) fireline intensity equations.",
    chartRosTitle: "Rate of Spread vs Wind Speed Across Terrain Slopes",
    chartRosSubtitle: "Rothermel nonlinear wind-slope coupling (m/min) at active moisture",
    chartAreaTitle: "Burned Hectares vs Time: Uncontained vs Phos-Chek Drop",
    chartAreaSubtitle: "Anderson elliptical area expansion with aerial barrier attenuation delta",
    legendUncontained: "Uncontained Spread (ha)",
    legendContained: "Phos-Chek Contained (ha)",
    legendSavedBand: "Protected Area Saved",
    legendSlope0: "0 deg Flat",
    legendSlope15: "15 deg Foothill",
    legendSlope30: "30 deg Steep Ridge",
    legendLivePoint: "Active State",
    intermediatesTitle: "Rothermel Intermediate State Vector",
    fuelMatrixTitle: "Anderson (1982) 4-Model Comparative Matrix (Current Weather)",
    colFuelModel: "Fuel Model",
    colLoad: "Fuel Load",
    colSav: "SAV Ratio",
    colRos: "ROS (m/min)",
    colByram: "Byram (kW/m)",
    colFlame: "Flame (m)",
    colClass: "NWCG Class",
    tankerHeader: "Aerial Tanker Phos-Chek Containment Optimizer",
    tankerSub: "VLAT DC-10, LAT BAe-146, SEAT AT-802F & CH-47D Helitanker corridor sizing at 0.407 L/m2 per level.",
    strategyLabel: "Fleet Dispatch Doctrine",
    stratBalanced: "Balanced Multi-Tier",
    stratVlatHeavy: "VLAT DC-10 Heavy Wall",
    stratRapidAttack: "Rapid Forward Attack",
    requiredLine: "Required Anchor Line",
    deployedLine: "Deployed Corridor",
    fireArrivalEta: "Firefront Arrival ETA",
    firstDropEta: "First Drop ETA",
    arrivalMargin: "Intercept Margin",
    holdingProb: "Barrier Hold Prob.",
    spottingBreach: "Spotting Jump Risk",
    totalRetardant: "Total Phos-Chek",
    missionCost: "Est. Sortie Cost",
    coverageReqVsApplied: "Coverage (Req / Applied)",
    fleetManifestTitle: "Optimized Aerial Sortie Manifest",
    colAircraft: "Aircraft",
    colRole: "Tactical Role",
    colSorties: "Sorties",
    colVolume: "Retardant (L)",
    colLinePerDrop: "Line / Drop",
    colTotalLine: "Total Line",
    colEta: "1st Drop ETA",
    colCost: "Cost (USD)",
    recommendationTitle: "Air Attack Tactical Advisory",
    statusHoldingHigh: "HIGH CONTAINMENT MARGIN",
    statusMarginal: "MARGINAL — REINFORCE FLANK",
    statusBreachLikely: "BREACH LIKELY — FALL BACK",
    exportHeader: "Containment Perimeter, CAP v1.2 & RFC 7946 GeoJSON Export",
    exportSub: "Deterministic GIS incident package with byte-for-byte Python FastAPI SHA-256 verification.",
    incidentNameLabel: "Incident Identifier",
    originCoordsLabel: "Sierra Canyon Origin",
    nwcgEnvelopeTitle: "NWCG Hauling Chart Suppression Envelope",
    capAlertTitle: "CAP v1.2 Common Alerting Protocol Dispatch",
    capSeverity: "Severity",
    capUrgency: "Urgency",
    capEvacRadius: "Downwind Evac Buffer",
    tacticalMapTitle: "Topographic Vector Overlay (RFC 7946 Preview)",
    tacticalMapSub: "Uncontained orange hull, contained sage hull, cyan Phos-Chek corridor & amber spotting zone.",
    payloadTitle: "GeoJSON + CAP v1.2 Payload Inspector",
    copyGeoJson: "COPY GEOJSON",
    copiedGeoJson: "COPIED",
    downloadGeoJson: "EXPORT .GEOJSON",
    downloadCap: "EXPORT CAP JSON",
    shaParityLabel: "Deterministic SHA-256 Digest (Python = TS)",
    supDirectHand: "Direct Hand Crews (< 350 kW/m)",
    supDozerSeat: "Dozers & SEAT Air Support (350-1700 kW/m)",
    supLatVlat: "LAT / VLAT Indirect Retardant (1700-3500 kW/m)",
    supExtremeCrown: "Extreme Crown & Spotting (> 3500 kW/m)",
    footerLeft: "PyroTwin v3.0 — Rothermel (1972) + Byram (1959) + Phos-Chek LC95A Digital Twin",
    footerRight: "Python 3.12 FastAPI + TypeScript 1:1 SHA-256 Parity | Zero Telemetry Leaks",
    loadingModule: "Initializing tactical telemetry module...",
    fpsLabel: "FRAME TELEMETRY",
    shortcutsTitle: "Studio Shortcuts",
    shortcutsHint: "Shortcuts",
    shortcutTabs: "Switch Tactical Views",
    shortcutPlayPause: "Play / Pause Fireline",
    shortcutResetCam: "Reset 3D Camera",
    shortcutLanguage: "Toggle EN / VI",
    shortcutToggleLegend: "Toggle Legend",
    shortcutClose: "Close",
  },
  vi: {
    brandTitle: "PYROTWIN",
    brandSubtitle: "Vật Lý Cháy Rừng Rothermel & Địa Hình 3D",
    engineBadge: "ROTHERMEL-1972 / V3.0",
    liveTwinStatus: "ĐÁM CHÁY ĐANG LAN",
    extinguishedStatus: "ĐÃ DẬP TẮT",
    tab01: "01 Mô Hình Địa Hình 3D",
    tab02: "02 Vật Lý Rothermel",
    tab03: "03 Điều Phối Máy Bay Chữa Cháy",
    tab04: "04 Khống Chế & Xuất Dữ Liệu",
    camOverview: "TOÀN CẢNH",
    camRidge: "SỐNG NÚI",
    camThermal: "NHIỆT ĐỘ",
    playSim: "CHẠY",
    pauseSim: "TẠM DỪNG",
    deployRetardant: "THẢ CHẤT CẢN LỬA PHOS-CHEK",
    recallRetardant: "THU HỒI TUYẾN CẢN LỬA",
    retardantActiveTag: "TUYẾN CẢN LỬA XANH ĐANG BẬT",
    retardantStandbyTag: "LAN TỰ DO CHƯA KHỐNG CHẾ",
    webglFallbackTitle: "Chế Độ Vector Địa Hình Đồng Bộ",
    webglFallbackSubtitle: "WebGL phần cứng không khả dụng — hiển thị bản đồ đường đồng mức SVG đồng bộ.",
    sceneCaption: "Kéo chuột để xoay hẻm núi | Cuộn để thu phóng | Bản đồ nhiệt đỉnh trực tiếp",
    kpiRos: "Tốc Độ Lan Lửa",
    kpiByram: "Cường Độ Byram",
    kpiFlame: "Chiều Cao Ngọn Lửa",
    kpiSpotting: "Tầm Bay Tàn Lửa",
    kpiSaved: "Diện Tích Bảo Vệ",
    kpiContainment: "Hiệu Quả Chặn Lửa",
    controlsTitle: "Bảng Điều Khiển Môi Trường Tác Chiến",
    fuelModelLabel: "Mô Hình Nhiên Liệu Anderson",
    windSpeedLabel: "Tốc Độ Gió 6m",
    windAzimuthLabel: "Hướng Gió Thổi",
    slopeLabel: "Độ Dốc Hẻm Núi",
    moistureLabel: "Độ Ẩm Vật Liệu Khô",
    humidityLabel: "Độ Ẩm Không Khí",
    durationLabel: "Thời Gian Mô Phỏng",
    dropDistanceLabel: "Cự Ly Tuyến Cản Lửa",
    coverageLevelLabel: "Cấp Phủ Phos-Chek",
    baseDistanceLabel: "Cự Ly Căn Cứ Bay",
    presetRedFlag: "Bụi Rậm Cấp Đỏ",
    presetSantaAna: "Gió Lốc Santa Ana",
    presetTimberPrescribed: "Thảm Lá Rừng Kín",
    physicsHeader: "Phân Tích Vật Lý Lan Lửa Bề Mặt Rothermel (1972)",
    physicsSub: "Vận tốc phản ứng Albini (1976), hệ số gió-dốc và cường độ tuyến lửa Byram (1959).",
    chartRosTitle: "Tốc Độ Lan Lửa Theo Vận Tốc Gió & Độ Dốc Địa Hình",
    chartRosSubtitle: "Đường cong phi tuyến gió-dốc Rothermel (m/phút) tại độ ẩm hiện tại",
    chartAreaTitle: "Diện Tích Cháy (ha) Theo Thời Gian: Chưa Chặn vs Phos-Chek",
    chartAreaSubtitle: "Mở rộng elip Anderson và vùng diện tích rừng được bảo vệ nhờ tuyến cản lửa",
    legendUncontained: "Chưa Khống Chế (ha)",
    legendContained: "Đã Thả Phos-Chek (ha)",
    legendSavedBand: "Rừng Được Bảo Vệ",
    legendSlope0: "0 độ Bằng phẳng",
    legendSlope15: "15 độ Chân đồi",
    legendSlope30: "30 độ Dốc đứng",
    legendLivePoint: "Điểm Vận Hành",
    intermediatesTitle: "Vector Tham Số Trung Gian Rothermel",
    fuelMatrixTitle: "Ma Trận So Sánh 4 Mô Hình Nhiên Liệu Anderson (Thời Tiết Hiện Tại)",
    colFuelModel: "Mô Hình Nhiên Liệu",
    colLoad: "Tải Nhiên Liệu",
    colSav: "Tỷ Số SAV",
    colRos: "Tốc Độ (m/ph)",
    colByram: "Byram (kW/m)",
    colFlame: "Lửa (m)",
    colClass: "Cấp NWCG",
    tankerHeader: "Tối Ưu Hóa Điều Phối Máy Bay Thả Chất Cản Lửa Phos-Chek",
    tankerSub: "Điều phối đội bay VLAT DC-10, LAT BAe-146, SEAT AT-802F & trực thăng CH-47D theo chuẩn USFS.",
    strategyLabel: "Học Thuyết Điều Phối Đội Bay",
    stratBalanced: "Cân Bằng Đa Tầng",
    stratVlatHeavy: "Tường Lửa VLAT DC-10",
    stratRapidAttack: "Đánh Chặn Nhanh Tuyến Đầu",
    requiredLine: "Chiều Dài Tuyến Yêu Cầu",
    deployedLine: "Tuyến Đã Triển Khai",
    fireArrivalEta: "Thời Gian Lửa Tới Tuyến",
    firstDropEta: "ETA Lượt Thả Đầu",
    arrivalMargin: "Biên Thời Gian Chặn",
    holdingProb: "Xác Suất Giữ Tuyến",
    spottingBreach: "Rủi Ro Tàn Lửa Vượt Tuyến",
    totalRetardant: "Tổng Phos-Chek",
    missionCost: "Chi Phí Dự Kiến",
    coverageReqVsApplied: "Cấp Phủ (Yêu Cầu / Áp Dụng)",
    fleetManifestTitle: "Danh Mục Phi Vụ Điều Phối Tối Ưu",
    colAircraft: "Tàu Bay",
    colRole: "Vai Trò Tác Chiến",
    colSorties: "Phi Vụ",
    colVolume: "Dung Tích (L)",
    colLinePerDrop: "Tuyến / Lượt",
    colTotalLine: "Tổng Tuyến",
    colEta: "ETA Lượt Đầu",
    colCost: "Chi Phí (USD)",
    recommendationTitle: "Khuyến Nghị Chỉ Huy Không Quân Chữa Cháy",
    statusHoldingHigh: "GIỮ TUYẾN AN TOÀN CAO",
    statusMarginal: "GIÁP RANH — TĂNG CƯỜNG CÁNH",
    statusBreachLikely: "NGUY CƠ VỠ TUYẾN — LÙI CHỐT",
    exportHeader: "Vành Đai Khống Chế, Cảnh Báo CAP v1.2 & Xuất GeoJSON RFC 7946",
    exportSub: "Gói dữ liệu sự cố GIS đồng bộ 1:1 với Python FastAPI qua mã kiểm chứng SHA-256.",
    incidentNameLabel: "Mã Định Danh Sự Cố",
    originCoordsLabel: "Tọa Độ Tâm Cháy Sierra",
    nwcgEnvelopeTitle: "Biểu Đồ Cấp Độ Khống Chế NWCG",
    capAlertTitle: "Bản Tin Cảnh Báo Khẩn Cấp CAP v1.2",
    capSeverity: "Mức Nghiêm Trọng",
    capUrgency: "Độ Khẩn Cấp",
    capEvacRadius: "Vành Đai Sơ Tán Xuôi Gió",
    tacticalMapTitle: "Bản Đồ Vector Địa Hình (Xem Trước RFC 7946)",
    tacticalMapSub: "Vùng cháy chưa chặn (cam), đã chặn (xanh lá), tuyến Phos-Chek (xanh lơ) và vùng tàn lửa.",
    payloadTitle: "Trình Kiểm Tra Dữ Liệu GeoJSON & CAP v1.2",
    copyGeoJson: "SAO CHÉP GEOJSON",
    copiedGeoJson: "ĐÃ SAO CHÉP",
    downloadGeoJson: "TẢI .GEOJSON",
    downloadCap: "TẢI CAP JSON",
    shaParityLabel: "Mã Kiểm Chứng SHA-256 (Python = TS)",
    supDirectHand: "Lực Lượng Mặt Đất Trực Tiếp (< 350 kW/m)",
    supDozerSeat: "Xe Ủi & Máy Bay SEAT (350-1700 kW/m)",
    supLatVlat: "Chặn Gián Tiếp LAT / VLAT (1700-3500 kW/m)",
    supExtremeCrown: "Cháy Tán Cực Đoan & Tàn Lửa (> 3500 kW/m)",
    footerLeft: "PyroTwin v3.0 — Bản Sao Số Cháy Rừng Rothermel (1972) + Byram (1959) + Phos-Chek",
    footerRight: "Đồng Bộ SHA-256 1:1 Python 3.12 FastAPI & TypeScript | Bảo Mật CSP Nghiêm Ngặt",
    loadingModule: "Đang khởi tạo mô-đun đo đạc tác chiến...",
    fpsLabel: "NHỊP KHUNG HÌNH",
    shortcutsTitle: "Phím Tắt Studio",
    shortcutsHint: "Phím tắt",
    shortcutTabs: "Chuyển Thẻ Tác Chiến",
    shortcutPlayPause: "Chạy / Tạm Dừng Đám Cháy",
    shortcutResetCam: "Đặt Lại Góc Nhìn 3D",
    shortcutLanguage: "Đổi Ngôn Ngữ EN / VI",
    shortcutToggleLegend: "Ẩn / Hiện Bảng Phím",
    shortcutClose: "Đóng",
  },
};
