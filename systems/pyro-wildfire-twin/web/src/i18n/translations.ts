/** Complete EN / VI bilingual tactical dictionary for PyroTwin v4.0 (ZERO emojis, concise VI labels). */

export type Locale = "en" | "vi";

export interface TranslationBundle {
  brandTitle: string;
  brandTag: string;
  incidentCode: string;
  liveTwinStatus: string;
  extinguishedStatus: string;
  apiDeterministic: string;
  apiLive: string;
  // Overlay modes (top masthead)
  overlayVisual: string;
  overlayFlir: string;
  overlayByram: string;
  overlaySpotting: string;
  // Collapsible drawer tabs (concise for zero VI truncation)
  drawerPhysics: string;
  drawerTankers: string;
  drawerFuels: string;
  drawerExport: string;
  drawerClose: string;
  railToggle: string;
  // Terrain click modes
  clickToolLabel: string;
  toolRetardant: string;
  toolIgnition: string;
  toolWind: string;
  clickHintRetardant: string;
  clickHintIgnition: string;
  clickHintWind: string;
  toastRetardantDropped: string;
  toastIgnitionMoved: string;
  toastWindShifted: string;
  // Camera & atmosphere presets
  camHero: string;
  camTanker: string;
  camRidge: string;
  camFlir: string;
  atmoLabel: string;
  atmoDawn: string;
  atmoNoon: string;
  atmoSunset: string;
  atmoNight: string;
  playSim: string;
  pauseSim: string;
  deployRetardant: string;
  recallRetardant: string;
  retardantActiveTag: string;
  retardantStandbyTag: string;
  stageAriaLabel: string;
  hudTelemetryLabel: string;
  webglFallbackTitle: string;
  webglFallbackSubtitle: string;
  // KPI labels
  kpiRos: string;
  kpiByram: string;
  kpiFlame: string;
  kpiSpotting: string;
  kpiSaved: string;
  kpiContainment: string;
  // Controls rail
  controlsTitle: string;
  fuelModelLabel: string;
  fuelCatGrass: string;
  fuelCatShrub: string;
  fuelCatTimber: string;
  fuelCatSlash: string;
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
  forecastScrubLabel: string;
  uncertaintyRangeLabel: string;
  // Physics drawer
  physicsHeader: string;
  physicsSub: string;
  chartUncertaintyTitle: string;
  chartUncertaintySub: string;
  chartRosTitle: string;
  chartRosSubtitle: string;
  legendUncontained: string;
  legendContained: string;
  legendP10P90: string;
  legendSlope0: string;
  legendSlope15: string;
  legendSlope30: string;
  intermediatesTitle: string;
  // Fuel comparator drawer
  fuelMatrixTitle: string;
  fuelMatrixSub: string;
  colFuelModel: string;
  colLoad: string;
  colSav: string;
  colRos: string;
  colByram: string;
  colFlame: string;
  colClass: string;
  nwcgEnvelopeTitle: string;
  // Tanker drawer
  tankerHeader: string;
  tankerSub: string;
  strategyLabel: string;
  stratBalanced: string;
  stratVlatHeavy: string;
  stratRapidAttack: string;
  stratCompareTitle: string;
  costPerHaLabel: string;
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
  colSorties: string;
  colVolume: string;
  colTotalLine: string;
  colEta: string;
  colCost: string;
  recommendationTitle: string;
  statusHoldingHigh: string;
  statusMarginal: string;
  statusBreachLikely: string;
  // Export & ICS-209 drawer
  exportHeader: string;
  exportSub: string;
  incidentNameLabel: string;
  originCoordsLabel: string;
  capAlertTitle: string;
  capSeverity: string;
  capUrgency: string;
  capEvacRadius: string;
  tacticalMapTitle: string;
  copyGeoJson: string;
  copiedGeoJson: string;
  downloadGeoJson: string;
  downloadCap: string;
  printIcs209: string;
  shaParityLabel: string;
  ics209Title: string;
  ics209Subtitle: string;
  // Suppression classes
  supDirectHand: string;
  supDozerSeat: string;
  supLatVlat: string;
  supExtremeCrown: string;
  // Telemetry & shortcuts
  loadingModule: string;
  fpsLabel: string;
  shortcutsTitle: string;
  shortcutDrawers: string;
  shortcutPlayPause: string;
  shortcutResetCam: string;
  shortcutLanguage: string;
  shortcutToggleLegend: string;
  shortcutClose: string;
  // Living World Activity Director (Wave 18)
  choreoBarLabel: string;
  choreoPhaseRecon: string;
  choreoPhaseAirtanker: string;
  choreoPhaseWindGust: string;
  choreoPhaseLineHeld: string;
  choreoAutoCycle: string;
  choreoAutoCycleTitle: string;
  docsLauncher: string;
  docsLauncherTitle: string;
  // Wave 19E Procedural Web Audio Foley & 4-Stop Guided Cinematic Tour
  soundOff: string;
  soundOn: string;
  soundToggleTitle: string;
  tourIdle: string;
  tourActivePrefix: string;
  tourToggleTitle: string;
  tourStopCommand: string;
  tourStopAirtanker: string;
  tourStopHelicopter: string;
  tourStopBasin: string;
}

export const TRANSLATIONS: Record<Locale, TranslationBundle> = {
  en: {
    brandTitle: "PYROTWIN",
    brandTag: "SIERRA GIS COMMAND",
    incidentCode: "SIERRA-RIDGE-048",
    liveTwinStatus: "ACTIVE FRONT",
    extinguishedStatus: "EXTINGUISHED",
    apiDeterministic: "DETERMINISTIC TWIN",
    apiLive: "LIVE API",
    overlayVisual: "Visual",
    overlayFlir: "FLIR IR",
    overlayByram: "Byram kW/m",
    overlaySpotting: "Spotting",
    drawerPhysics: "Rothermel",
    drawerTankers: "Tankers",
    drawerFuels: "4 Fuels",
    drawerExport: "ICS-209",
    drawerClose: "Close",
    railToggle: "Controls",
    clickToolLabel: "3D Canyon Click Tool",
    toolRetardant: "Drop Line",
    toolIgnition: "Ignition",
    toolWind: "Wind Shift",
    clickHintRetardant: "Click ridge: paint Phos-Chek line | Drag: orbit",
    clickHintIgnition: "Click canyon: move ignition & sample slope",
    clickHintWind: "Click terrain: steer downwind vector",
    toastRetardantDropped: "Phos-Chek line painted at",
    toastIgnitionMoved: "Ignition relocated | slope",
    toastWindShifted: "Wind shifted to bearing",
    camHero: "Hero",
    camTanker: "VLAT",
    camRidge: "Ridge",
    camFlir: "Top-Down",
    atmoLabel: "Atmosphere",
    atmoDawn: "Dawn",
    atmoNoon: "Noon",
    atmoSunset: "Sunset",
    atmoNight: "Night",
    playSim: "PLAY",
    pauseSim: "PAUSE",
    deployRetardant: "DEPLOY PHOS-CHEK",
    recallRetardant: "RECALL BARRIER",
    retardantActiveTag: "PHOS-CHEK LINE ACTIVE",
    retardantStandbyTag: "UNCONTAINED FRONT",
    stageAriaLabel: "Sierra Nevada 3D Wildfire Canyon Theater",
    hudTelemetryLabel: "Live Fireline Telemetry",
    webglFallbackTitle: "Topographic Vector Telemetry Mode",
    webglFallbackSubtitle: "WebGL unavailable — rendering synchronized canyon contour twin.",
    kpiRos: "ROS",
    kpiByram: "Byram",
    kpiFlame: "Flame",
    kpiSpotting: "Spotting",
    kpiSaved: "Saved",
    kpiContainment: "Hold Eff.",
    controlsTitle: "Command Controls",
    fuelModelLabel: "Anderson Fuel Model",
    fuelCatGrass: "Grass",
    fuelCatShrub: "Shrub",
    fuelCatTimber: "Timber",
    fuelCatSlash: "Slash",
    windSpeedLabel: "20-ft Wind Speed",
    windAzimuthLabel: "Wind Azimuth",
    slopeLabel: "Canyon Slope",
    moistureLabel: "Fuel Moisture",
    humidityLabel: "Rel. Humidity",
    durationLabel: "Horizon",
    dropDistanceLabel: "Drop Standoff",
    coverageLevelLabel: "Phos-Chek Level",
    baseDistanceLabel: "Tanker Base Dist.",
    presetRedFlag: "Red Flag",
    presetSantaAna: "Santa Ana",
    presetTimberPrescribed: "Timber",
    forecastScrubLabel: "Forecast",
    uncertaintyRangeLabel: "P10-P90",
    physicsHeader: "Rothermel (1972) & Wind Uncertainty",
    physicsSub: "Exact Albini (1976) spread + 10th-90th percentile gust envelopes (0-240 min).",
    chartUncertaintyTitle: "0-240m Area Forecast (P10 / P50 / P90)",
    chartUncertaintySub: "Wind uncertainty band vs Phos-Chek contained area (ha)",
    chartRosTitle: "ROS vs Wind Across Slopes",
    chartRosSubtitle: "Nonlinear wind-slope coupling (m/min)",
    legendUncontained: "P50 Uncontained",
    legendContained: "Phos-Chek Contained",
    legendP10P90: "P10-P90 Band",
    legendSlope0: "0 deg",
    legendSlope15: "15 deg",
    legendSlope30: "30 deg",
    intermediatesTitle: "Rothermel State Vector",
    fuelMatrixTitle: "4-Fuel-Model Comparator",
    fuelMatrixSub: "Click any Anderson model to apply live to the 3D canyon.",
    colFuelModel: "Model",
    colLoad: "Load",
    colSav: "SAV",
    colRos: "ROS",
    colByram: "Byram",
    colFlame: "Flame",
    colClass: "NWCG Class",
    nwcgEnvelopeTitle: "NWCG Hauling Chart",
    tankerHeader: "Aerial Phos-Chek Dispatch Optimizer",
    tankerSub: "SEAT / LAT / VLAT DC-10 cost-vs-hectares trade-off at 0.407 L/m2/level.",
    strategyLabel: "Dispatch Doctrine",
    stratBalanced: "Balanced",
    stratVlatHeavy: "VLAT Wall",
    stratRapidAttack: "Rapid Air",
    stratCompareTitle: "3-Doctrine Cost vs Hold Matrix",
    costPerHaLabel: "Cost / ha Saved",
    requiredLine: "Req. Line",
    deployedLine: "Deployed",
    fireArrivalEta: "Fire ETA",
    firstDropEta: "1st Drop",
    arrivalMargin: "Margin",
    holdingProb: "Barrier Hold Prob.",
    spottingBreach: "Spotting Jump Risk",
    totalRetardant: "Phos-Chek Vol.",
    missionCost: "Sortie Cost",
    coverageReqVsApplied: "Level Req/App",
    fleetManifestTitle: "Active Sortie Manifest",
    colAircraft: "Aircraft",
    colSorties: "Qty",
    colVolume: "Liters",
    colTotalLine: "Line",
    colEta: "ETA",
    colCost: "USD",
    recommendationTitle: "Air Attack Advisory",
    statusHoldingHigh: "HOLDING HIGH",
    statusMarginal: "MARGINAL",
    statusBreachLikely: "BREACH LIKELY",
    exportHeader: "GeoJSON, CAP v1.2 & NWCG ICS-209",
    exportSub: "RFC 7946 fire perimeter & printable ICS-209 SitRep with Python=TS SHA-256.",
    incidentNameLabel: "Incident ID",
    originCoordsLabel: "Sierra Origin",
    capAlertTitle: "CAP v1.2 Alert Package",
    capSeverity: "Severity",
    capUrgency: "Urgency",
    capEvacRadius: "Evac Buffer",
    tacticalMapTitle: "RFC 7946 Vector Footprint",
    copyGeoJson: "Copy JSON",
    copiedGeoJson: "Copied",
    downloadGeoJson: "GeoJSON",
    downloadCap: "CAP Alert",
    printIcs209: "Print ICS-209 PDF",
    shaParityLabel: "Cross-Runtime SHA-256 Parity (Py = TS)",
    ics209Title: "NWCG ICS-209 INCIDENT STATUS SUMMARY",
    ics209Subtitle: "PyroTwin v4.0 Deterministic Rothermel-Byram Operational SitRep",
    supDirectHand: "Direct Hand (< 350 kW/m)",
    supDozerSeat: "Dozer & SEAT (350-1700)",
    supLatVlat: "LAT / VLAT (1700-3500)",
    supExtremeCrown: "Extreme Crown (> 3500)",
    loadingModule: "Initializing Sierra GIS Theater...",
    fpsLabel: "FPS",
    shortcutsTitle: "Command Shortcuts",
    shortcutDrawers: "Toggle Analysis Drawers",
    shortcutPlayPause: "Play / Pause Front",
    shortcutResetCam: "Reset Hero Camera",
    shortcutLanguage: "Toggle EN / VI",
    shortcutToggleLegend: "Toggle Shortcuts",
    shortcutClose: "Close",
    choreoBarLabel: "Living World Activity Director",
    choreoPhaseRecon: "01 Recon Sweep",
    choreoPhaseAirtanker: "02 Airtanker Drop",
    choreoPhaseWindGust: "03 Wind Gust",
    choreoPhaseLineHeld: "04 Line Held",
    choreoAutoCycle: "Auto",
    choreoAutoCycleTitle: "Toggle automatic 4-phase choreography cycle",
    docsLauncher: "Docs",
    docsLauncherTitle: "Open PyroTwin Engineering Dossier & Guide",
    soundOff: "Sound: OFF",
    soundOn: "Sound: ON",
    soundToggleTitle: "Toggle procedural Sierra wildfire & aerial tanker Web Audio foley",
    tourIdle: "Tour",
    tourActivePrefix: "Tour",
    tourToggleTitle: "Start or stop 4-stop guided cinematic canyon camera tour",
    tourStopCommand: "1/4 Command Post",
    tourStopAirtanker: "2/4 DC-10 VLAT Drop",
    tourStopHelicopter: "3/4 Bell-412 IR LiDAR",
    tourStopBasin: "4/4 Sierra Basin",
  },
  vi: {
    brandTitle: "PYROTWIN",
    brandTag: "CHỈ HUY CHÁY RỪNG GIS",
    incidentCode: "SIERRA-RIDGE-048",
    liveTwinStatus: "ĐANG LAN",
    extinguishedStatus: "ĐÃ TẮT",
    apiDeterministic: "BẢN SAO SỐ",
    apiLive: "API TRỰC TIẾP",
    overlayVisual: "Thực tế",
    overlayFlir: "Nhiệt FLIR",
    overlayByram: "Nhiệt Byram",
    overlaySpotting: "Tàn lửa",
    drawerPhysics: "Vật lý",
    drawerTankers: "Máy bay",
    drawerFuels: "4 Vật liệu",
    drawerExport: "ICS-209",
    drawerClose: "Đóng",
    railToggle: "Điều khiển",
    clickToolLabel: "Tương Tác Địa Hình 3D",
    toolRetardant: "Cản lửa",
    toolIgnition: "Tâm cháy",
    toolWind: "Gió",
    clickHintRetardant: "Nhấp sống núi: rải tuyến Phos-Chek | Kéo: xoay",
    clickHintIgnition: "Nhấp địa hình: dời tâm cháy & đo độ dốc",
    clickHintWind: "Nhấp địa hình: xoay hướng gió xuôi chiều",
    toastRetardantDropped: "Đã rải tuyến Phos-Chek tại",
    toastIgnitionMoved: "Đã dời điểm cháy | dốc",
    toastWindShifted: "Đã xoay hướng gió về",
    camHero: "Toàn cảnh",
    camTanker: "DC-10",
    camRidge: "Sống núi",
    camFlir: "Vệ tinh",
    atmoLabel: "Ánh sáng",
    atmoDawn: "Sáng",
    atmoNoon: "Trưa",
    atmoSunset: "Chiều",
    atmoNight: "Đêm",
    playSim: "CHẠY",
    pauseSim: "DỪNG",
    deployRetardant: "RẢI PHOS-CHEK",
    recallRetardant: "THU HỒI TUYẾN",
    retardantActiveTag: "TUYẾN PHOS-CHEK ĐANG BẬT",
    retardantStandbyTag: "CHÁY LAN TỰ DO",
    stageAriaLabel: "Sân khấu địa hình cháy rừng 3D Sierra Nevada",
    hudTelemetryLabel: "Thông số tuyến lửa trực tiếp",
    webglFallbackTitle: "Chế Độ Vector Địa Hình Đồng Bộ",
    webglFallbackSubtitle: "WebGL không khả dụng — hiển thị bản đồ đường đồng mức đồng bộ.",
    kpiRos: "Tốc độ lan",
    kpiByram: "Byram",
    kpiFlame: "Ngọn lửa",
    kpiSpotting: "Tàn lửa",
    kpiSaved: "Bảo vệ",
    kpiContainment: "Chặn lửa",
    controlsTitle: "Điều Khiển Tác Chiến",
    fuelModelLabel: "Nhiên Liệu Anderson",
    fuelCatGrass: "Cỏ khô",
    fuelCatShrub: "Bụi rậm",
    fuelCatTimber: "Rừng kín",
    fuelCatSlash: "Cành khô",
    windSpeedLabel: "Tốc Độ Gió 6m",
    windAzimuthLabel: "Hướng Gió",
    slopeLabel: "Độ Dốc Hẻm Núi",
    moistureLabel: "Độ Ẩm Nhiên Liệu",
    humidityLabel: "Độ Ẩm KK",
    durationLabel: "Khung Thời Gian",
    dropDistanceLabel: "Cự Ly Rải Chặn",
    coverageLevelLabel: "Cấp Phos-Chek",
    baseDistanceLabel: "Cự Ly Sân Bay",
    presetRedFlag: "Báo Đỏ",
    presetSantaAna: "Santa Ana",
    presetTimberPrescribed: "Rừng Kín",
    forecastScrubLabel: "Dự báo",
    uncertaintyRangeLabel: "P10-P90",
    physicsHeader: "Vật Lý Rothermel & Bất Định Gió",
    physicsSub: "Phương trình Albini (1976) & biên độ gió P10-P90 (0-240 phút).",
    chartUncertaintyTitle: "Dự Báo Diện Tích 0-240p (P10/P50/P90)",
    chartUncertaintySub: "Dải bất định gió so với diện tích đã chặn (ha)",
    chartRosTitle: "Tốc Độ Lan Theo Gió & Độ Dốc",
    chartRosSubtitle: "Liên kết phi tuyến gió-dốc (m/phút)",
    legendUncontained: "P50 Tự do",
    legendContained: "Chặn Phos-Chek",
    legendP10P90: "Dải P10-P90",
    legendSlope0: "0 độ",
    legendSlope15: "15 độ",
    legendSlope30: "30 độ",
    intermediatesTitle: "Vector Trạng Thái Rothermel",
    fuelMatrixTitle: "So Sánh 4 Mô Hình Nhiên Liệu",
    fuelMatrixSub: "Nhấp mô hình bất kỳ để áp dụng ngay vào hẻm núi 3D.",
    colFuelModel: "Mô hình",
    colLoad: "Tải",
    colSav: "SAV",
    colRos: "ROS",
    colByram: "Byram",
    colFlame: "Lửa",
    colClass: "Cấp NWCG",
    nwcgEnvelopeTitle: "Khung Chế Ngự NWCG",
    tankerHeader: "Tối Ưu Điều Phối Máy Bay Chữa Cháy",
    tankerSub: "Cân bằng chi phí & ha cứu được cho SEAT / LAT / VLAT DC-10.",
    strategyLabel: "Học Thuyết Tác Chiến",
    stratBalanced: "Cân bằng",
    stratVlatHeavy: "Tường VLAT",
    stratRapidAttack: "Đánh nhanh",
    stratCompareTitle: "So Sánh Chi Phí & Tỷ Lệ Chặn",
    costPerHaLabel: "Chi phí / ha cứu",
    requiredLine: "Tuyến cần",
    deployedLine: "Đã rải",
    fireArrivalEta: "Lửa tới",
    firstDropEta: "Thả đầu",
    arrivalMargin: "Biên an toàn",
    holdingProb: "Xác Suất Giữ Tuyến",
    spottingBreach: "Rủi Ro Tàn Lửa Vượt",
    totalRetardant: "Tổng Phos-Chek",
    missionCost: "Chi Phí Bay",
    coverageReqVsApplied: "Cấp Cần/Dùng",
    fleetManifestTitle: "Danh Mục Phi Vụ Điều Phối",
    colAircraft: "Phi cơ",
    colSorties: "Chuyến",
    colVolume: "Lít",
    colTotalLine: "Tuyến",
    colEta: "ETA",
    colCost: "USD",
    recommendationTitle: "Khuyến Nghị Không Chiến",
    statusHoldingHigh: "GIỮ TUYẾN TỐT",
    statusMarginal: "CẦN TĂNG CƯỜNG",
    statusBreachLikely: "NGUY CƠ VỠ TUYẾN",
    exportHeader: "Xuất GeoJSON, CAP v1.2 & ICS-209",
    exportSub: "Ranh giới cháy RFC 7946 & báo cáo ICS-209 chuẩn đối soát SHA-256.",
    incidentNameLabel: "Mã Sự Cố",
    originCoordsLabel: "Tọa Độ Sierra",
    capAlertTitle: "Cảnh Báo CAP v1.2",
    capSeverity: "Mức độ",
    capUrgency: "Khẩn cấp",
    capEvacRadius: "Vành đai sơ tán",
    tacticalMapTitle: "Bản Đồ Vector RFC 7946",
    copyGeoJson: "Sao chép",
    copiedGeoJson: "Đã chép",
    downloadGeoJson: "GeoJSON",
    downloadCap: "CAP JSON",
    printIcs209: "In Báo Cáo ICS-209",
    shaParityLabel: "Mã Băm SHA-256 Đối Soát (Py = TS)",
    ics209Title: "BÁO CÁO TÌNH HUỐNG CHÁY RỪNG NWCG ICS-209",
    ics209Subtitle: "PyroTwin v4.0 Bản Sao Số Rothermel-Byram",
    supDirectHand: "Trực tiếp (< 350 kW/m)",
    supDozerSeat: "Ủi & SEAT (350-1700)",
    supLatVlat: "LAT / VLAT (1700-3500)",
    supExtremeCrown: "Cháy tán cực mạnh (> 3500)",
    loadingModule: "Đang khởi tạo sân khấu GIS Sierra...",
    fpsLabel: "FPS",
    shortcutsTitle: "Phím Tắt Chỉ Huy",
    shortcutDrawers: "Bật/tắt ngăn phân tích",
    shortcutPlayPause: "Chạy / dừng tuyến lửa",
    shortcutResetCam: "Đặt lại góc nhìn chuẩn",
    shortcutLanguage: "Chuyển EN / VI",
    shortcutToggleLegend: "Hiện/ẩn bảng phím tắt",
    shortcutClose: "Đóng",
    choreoBarLabel: "Điều Phối Hoạt Cảnh 3D Trực Tiếp",
    choreoPhaseRecon: "01 Trực Thăng Trinh Sát Nhiệt",
    choreoPhaseAirtanker: "02 Máy Bay Thả Chất Chống Cháy",
    choreoPhaseWindGust: "03 Cảnh Báo Gió Giật Santa Ana",
    choreoPhaseLineHeld: "04 Khống Chế Vành Đai 100%",
    choreoAutoCycle: "Tự động",
    choreoAutoCycleTitle: "Bật/tắt tự động luân chuyển 4 pha tác chiến",
    docsLauncher: "Tài liệu",
    docsLauncherTitle: "Mở Hồ Sơ Kỹ Thuật & Hướng Dẫn PyroTwin",
    soundOff: "Âm: TẮT",
    soundOn: "Âm: BẬT",
    soundToggleTitle: "Bật/tắt âm thanh mô phỏng cháy rừng & máy bay DC-10",
    tourIdle: "Tham quan",
    tourActivePrefix: "Tour",
    tourToggleTitle: "Bật/tắt hành trình camera điện ảnh 4 điểm dừng",
    tourStopCommand: "1/4 Trạm Chỉ Huy",
    tourStopAirtanker: "2/4 DC-10 Rải Cản Lửa",
    tourStopHelicopter: "3/4 Trực Thăng LiDAR",
    tourStopBasin: "4/4 Toàn Cảnh Sierra",
  },
};
