export type Lang = "en" | "vi";

export interface TranslationStrings {
  brandTitle: string;
  brandSubtitle: string;
  pipelineTag: string;
  tabGamut: string;
  tabScopes: string;
  tabColorChecker: string;
  tabExport: string;
  targetSdr100: string;
  targetHdr1000: string;
  targetHdr4000: string;
  kpiWorkingSpace: string;
  kpiTargetDisplay: string;
  kpiMeanDe00: string;
  kpiMaxDe00: string;
  kpiAcesVolume: string;
  kpiClipCrush: string;
  kpiOogPatches: string;
  camGamut: string;
  camLattice: string;
  camChromaticity: string;
  viewportTitle: string;
  viewportSubtitle: string;
  viewportHint: string;
  layerSrgb: string;
  layerP3: string;
  layerRec2020: string;
  layerAcescg: string;
  layerLattice: string;
  layerPatches: string;
  consoleTitle: string;
  consolePresets: string;
  consoleReset: string;
  workingSpaceLabel: string;
  targetDisplayLabel: string;
  exposureLabel: string;
  temperatureLabel: string;
  tintLabel: string;
  contrastLabel: string;
  saturationLabel: string;
  liftTitle: string;
  gammaTitle: string;
  gainTitle: string;
  cdlSummaryTitle: string;
  cdlSlope: string;
  cdlOffset: string;
  cdlPower: string;
  cdlSat: string;
  cieChartTitle: string;
  cieChartSub: string;
  toneChartTitle: string;
  toneChartSub: string;
  paradeChartTitle: string;
  paradeChartSub: string;
  checkerTitle: string;
  checkerSub: string;
  checkerRefVsGraded: string;
  checkerInspectorTitle: string;
  checkerBarTitle: string;
  checkerCinemaLimit: string;
  checkerBroadcastLimit: string;
  exportTitle: string;
  exportSub: string;
  exportLutTitle: string;
  exportResolution: string;
  exportEntries: string;
  exportChecksum: string;
  exportMeanShift: string;
  exportClipped: string;
  exportDownloadCube: string;
  exportDownloadCdl: string;
  exportCopyCdl: string;
  exportCopied: string;
  exportCubePreviewTitle: string;
  exportCdlXmlTitle: string;
  exportGamutTableTitle: string;
  exportApiSyncBtn: string;
  exportApiSyncIdle: string;
  exportApiSyncOk: string;
  exportApiSyncOffline: string;
  loadingPanel: string;
  fallbackViewportNote: string;
  inGamut: string;
  outOfGamut: string;
  footerLine: string;
  playTurntable: string;
  pauseTurntable: string;
  fpsLabel: string;
  shortcutsTitle: string;
  shortcutTabs: string;
  shortcutPlayPause: string;
  shortcutResetCam: string;
  shortcutLanguage: string;
  shortcutToggleLegend: string;
  shortcutClose: string;
}

export const TRANSLATIONS: Record<Lang, TranslationStrings> = {
  en: {
    brandTitle: "PRISM COLOR CINEMA",
    brandSubtitle: "ACES 2.0 DI Mastering & 3D LUT Studio",
    pipelineTag: "AP1 D60 -> BRADFORD -> D65 OKLab",
    tabGamut: "01 3D Gamut & LUT Lattice",
    tabScopes: "02 Scopes & Tone Map",
    tabColorChecker: "03 ColorChecker DeltaE",
    tabExport: "04 .cube LUT & CDL Export",
    targetSdr100: "SDR 100 nits",
    targetHdr1000: "HDR PQ 1000",
    targetHdr4000: "HDR PQ 4000",
    kpiWorkingSpace: "WORKING GAMUT",
    kpiTargetDisplay: "ACES 2.0 OUTPUT",
    kpiMeanDe00: "MEAN CIEDE2000",
    kpiMaxDe00: "MAX / P95 DE00",
    kpiAcesVolume: "ACEScg OKLab VOL",
    kpiClipCrush: "CLIP / CRUSH",
    kpiOogPatches: "OOG PATCHES",
    camGamut: "GAMUT",
    camLattice: "LUT LATTICE",
    camChromaticity: "CHROMATICITY",
    viewportTitle: "3D OKLab Gamut Volume & Deformable 9x9x9 RGB LUT Lattice",
    viewportSubtitle: "Volumetric hull comparison (sRGB / P3 / Rec.2020 / ACEScg) with real-time 729-node LUT warp",
    viewportHint: "Drag to orbit | Scroll to zoom | Presets glide camera smoothly",
    layerSrgb: "sRGB / Rec.709",
    layerP3: "Display P3",
    layerRec2020: "Rec.2020",
    layerAcescg: "ACEScg AP1",
    layerLattice: "9x9x9 LUT Lattice",
    layerPatches: "ColorChecker 24",
    consoleTitle: "PRIMARY DI GRADING CONSOLE",
    consolePresets: "CINEMA LOOK PRESETS",
    consoleReset: "Reset Grade",
    workingSpaceLabel: "Working Space",
    targetDisplayLabel: "Mastering Target",
    exposureLabel: "Exposure (EV)",
    temperatureLabel: "Color Temp (K)",
    tintLabel: "Tint (G / M)",
    contrastLabel: "Contrast (0.18 Pivot)",
    saturationLabel: "Saturation",
    liftTitle: "LIFT (SHADOWS)",
    gammaTitle: "GAMMA (MIDTONES)",
    gainTitle: "GAIN (HIGHLIGHTS)",
    cdlSummaryTitle: "LIVE ASC-CDL SOP + SAT",
    cdlSlope: "SLOPE",
    cdlOffset: "OFFSET",
    cdlPower: "POWER",
    cdlSat: "SAT",
    cieChartTitle: "CIE 1931 xy Chromaticity Horseshoe & Gamut Triangles",
    cieChartSub: "Spectral locus 380-700nm, D65/D60 white points, and ColorChecker shift vectors",
    toneChartTitle: "ACES 2.0 Filmic S-Curve Tone Scale (SDR 100 vs HDR PQ 1000 / 4000)",
    toneChartSub: "Scene-referred linear EV (-6.5 to +10 EV) anchored at 18% middle gray",
    paradeChartTitle: "RGB Parade & Luminance Waveform Scope (IRE / PQ Signal)",
    paradeChartSub: "6-zone cinema calibration sweep reacting live to Lift / Gamma / Gain / CDL",
    checkerTitle: "24-Patch MacBeth ColorChecker Classic Lightbox",
    checkerSub: "Split swatch (Reference D65 left vs ACES 2.0 Graded right) with ISO CIEDE2000 audit",
    checkerRefVsGraded: "REF vs GRADED",
    checkerInspectorTitle: "Color Space Transform Inspector (Bradford D60/D65)",
    checkerBarTitle: "Per-Patch CIEDE2000 Perceptual Error Distribution",
    checkerCinemaLimit: "Cinema Ref (1.0)",
    checkerBroadcastLimit: "Broadcast Tol (2.0)",
    exportTitle: "Iridas 3D .cube LUT & ASC-CDL v1.2 Mastering Export",
    exportSub: "Generate spec-compliant 33x33x33 (35,937 entries) Red-fastest .cube LUT and XML CDL sidecar",
    exportLutTitle: "LUT Identifier / Title",
    exportResolution: "Cube Resolution",
    exportEntries: "3D LUT ENTRIES",
    exportChecksum: "CONTENT DIGEST",
    exportMeanShift: "MEAN RGB DELTA",
    exportClipped: "CLIPPED NODES",
    exportDownloadCube: "Download .cube LUT",
    exportDownloadCdl: "Download .cdl XML",
    exportCopyCdl: "Copy CDL XML",
    exportCopied: "Copied",
    exportCubePreviewTitle: "Iridas .cube Payload Preview (Red-Fastest Lattice)",
    exportCdlXmlTitle: "ASC-CDL v1.2 XML Sidecar (<ColorDecisionList>)",
    exportGamutTableTitle: "Gamut Area, CIE 1931 %, Pointer Coverage & 3D OKLab Volume",
    exportApiSyncBtn: "Verify via Local FastAPI (:8000)",
    exportApiSyncIdle: "Running 1:1 Browser TypeScript Color Twin (Zero-Latency Offline Ready)",
    exportApiSyncOk: "Verified parity with local FastAPI Python 3.12 backend",
    exportApiSyncOffline: "Local FastAPI (:8000) unreachable; continuing on 1:1 TypeScript Color Twin",
    loadingPanel: "Loading studio module...",
    fallbackViewportNote: "Software 2D OKLab Isometric Projection (WebGL fallback)",
    inGamut: "IN GAMUT",
    outOfGamut: "OUT OF GAMUT",
    footerLine: "Prism Color Cinema v3.0 | ACES 2.0 AP1 + Bradford D60/D65 + OKLab + CIEDE2000 + Iridas 33x33x33 .cube",
    playTurntable: "PLAY",
    pauseTurntable: "PAUSE",
    fpsLabel: "FRAME TELEMETRY",
    shortcutsTitle: "Studio Shortcuts",
    shortcutTabs: "Switch Mastering Modules",
    shortcutPlayPause: "Play / Pause Turntable",
    shortcutResetCam: "Reset 3D Camera",
    shortcutLanguage: "Toggle EN / VI",
    shortcutToggleLegend: "Toggle Legend",
    shortcutClose: "Close",
  },
  vi: {
    brandTitle: "PRISM COLOR CINEMA",
    brandSubtitle: "Chinh mau ACES 2.0 & Studio LUT 3D",
    pipelineTag: "AP1 D60 -> BRADFORD -> D65 OKLab",
    tabGamut: "01 Gamut 3D & Luoi LUT",
    tabScopes: "02 Scopes & Tone Map",
    tabColorChecker: "03 ColorChecker DeltaE",
    tabExport: "04 Xuat .cube LUT & CDL",
    targetSdr100: "SDR 100 nits",
    targetHdr1000: "HDR PQ 1000",
    targetHdr4000: "HDR PQ 4000",
    kpiWorkingSpace: "KHONG GIAN LAM VIEC",
    kpiTargetDisplay: "DAU RA ACES 2.0",
    kpiMeanDe00: "TB CIEDE2000",
    kpiMaxDe00: "MAX / P95 DE00",
    kpiAcesVolume: "THE TICH OKLab AP1",
    kpiClipCrush: "CHAY SANG / BET TOI",
    kpiOogPatches: "O VUOT GAMUT",
    camGamut: "GAMUT",
    camLattice: "LUOI LUT",
    camChromaticity: "SAC DO",
    viewportTitle: "The tich Gamut OKLab 3D & Luoi LUT RGB 9x9x9 Bien dang",
    viewportSubtitle: "So sanh vo the tich (sRGB / P3 / Rec.2020 / ACEScg) cung luoi LUT 729 dinh thoi gian thuc",
    viewportHint: "Keo de xoay | Cuon de thu phong | Chon goc quay san",
    layerSrgb: "sRGB / Rec.709",
    layerP3: "Display P3",
    layerRec2020: "Rec.2020",
    layerAcescg: "ACEScg AP1",
    layerLattice: "Luoi LUT 9x9x9",
    layerPatches: "24 O ColorChecker",
    consoleTitle: "BANG CHINH MAU DI CHINH",
    consolePresets: "BO MAU DIEN ANH",
    consoleReset: "Dat lai mau",
    workingSpaceLabel: "Khong gian xu ly",
    targetDisplayLabel: "Chuan hien thi Master",
    exposureLabel: "Phơi sang (EV)",
    temperatureLabel: "Nhiet do mau (K)",
    tintLabel: "Sac thai (G / M)",
    contrastLabel: "Tuong phan (Tam 0.18)",
    saturationLabel: "Do bao hoa",
    liftTitle: "LIFT (VUNG TOI)",
    gammaTitle: "GAMMA (TRUNG TINH)",
    gainTitle: "GAIN (VUNG SANG)",
    cdlSummaryTitle: "THONG SO ASC-CDL SOP + SAT",
    cdlSlope: "SLOPE",
    cdlOffset: "OFFSET",
    cdlPower: "POWER",
    cdlSat: "SAT",
    cieChartTitle: "Bieu do Sac do CIE 1931 xy & Tam giac Gamut",
    cieChartSub: "Quy tich pho 380-700nm, diem trang D65/D60 va vector dich chuyen ColorChecker",
    toneChartTitle: "Duong cong Chu S ACES 2.0 (SDR 100 vs HDR PQ 1000 / 4000)",
    toneChartSub: "Tuyen tinh theo EV (-6.5 den +10 EV) neo tai xam chuan 18%",
    paradeChartTitle: "RGB Parade & Waveform Do sang (IRE / Tin hieu PQ)",
    paradeChartSub: "Quet hieu chuan 6 vung dien anh phan hoi truc tiep theo Lift / Gamma / Gain",
    checkerTitle: "Bang den 24 O MacBeth ColorChecker Classic",
    checkerSub: "Chia doi mau (Chuan D65 trai vs ACES 2.0 phai) kem kiem dinh ISO CIEDE2000",
    checkerRefVsGraded: "CHUAN vs CHINH",
    checkerInspectorTitle: "Phan tich Chuyen doi Khong gian mau (Bradford D60/D65)",
    checkerBarTitle: "Phan bo Sai lech Cam nhan CIEDE2000 theo 24 O mau",
    checkerCinemaLimit: "Chuan Dien anh (1.0)",
    checkerBroadcastLimit: "Chuan Phat song (2.0)",
    exportTitle: "Xuat 3D LUT .cube Iridas & ASC-CDL v1.2 XML",
    exportSub: "Tao tep .cube 33x33x33 (35,937 diem, kenh Do nhanh nhat) va XML CDL chuan DI",
    exportLutTitle: "Ten goi / Tieu de LUT",
    exportResolution: "Do phan giai Cube",
    exportEntries: "SO DIEM LUT 3D",
    exportChecksum: "MA KIEM TOAN",
    exportMeanShift: "DO LECH RGB TB",
    exportClipped: "DIEM CAT NGUONG",
    exportDownloadCube: "Tai tep .cube LUT",
    exportDownloadCdl: "Tai tep .cdl XML",
    exportCopyCdl: "Sao chep CDL XML",
    exportCopied: "Da chep",
    exportCubePreviewTitle: "Xem truoc Noi dung Iridas .cube (Thu tu Kenh Do nhanh nhat)",
    exportCdlXmlTitle: "Tep kem ASC-CDL v1.2 XML (<ColorDecisionList>)",
    exportGamutTableTitle: "Dien tich Gamut, % CIE 1931, % Pointer & The tich OKLab 3D",
    exportApiSyncBtn: "Doi soat qua FastAPI (:8000)",
    exportApiSyncIdle: "Dang chay Dong bo TypeScript 1:1 tai trinh duyet (Khong do tre)",
    exportApiSyncOk: "Da xac thuc khop 1:1 voi may chu Python 3.12 FastAPI",
    exportApiSyncOffline: "Khong ket noi duoc FastAPI (:8000); tiep tuc chay Dong bo TypeScript 1:1",
    loadingPanel: "Dang tai mo-dun studio...",
    fallbackViewportNote: "Hinh chieu 2D OKLab phan mem (Du phong WebGL)",
    inGamut: "TRONG GAMUT",
    outOfGamut: "VUOT GAMUT",
    footerLine: "Prism Color Cinema v3.0 | ACES 2.0 AP1 + Bradford D60/D65 + OKLab + CIEDE2000 + Iridas 33x33x33 .cube",
    playTurntable: "CHAY",
    pauseTurntable: "TAM DUNG",
    fpsLabel: "NHIP KHUNG HINH",
    shortcutsTitle: "Phim tat Studio",
    shortcutTabs: "Chuyen Mo-dun Chinh mau",
    shortcutPlayPause: "Chay / Tam dung Xoay Gamut",
    shortcutResetCam: "Dat lai Goc nhin 3D",
    shortcutLanguage: "Doi Ngon ngu EN / VI",
    shortcutToggleLegend: "An / Hien Bang Phim",
    shortcutClose: "Dong",
  },
};
