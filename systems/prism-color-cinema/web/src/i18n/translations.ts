export type Lang = "en" | "vi";

export interface TranslationStrings {
  brandTitle: string;
  brandSubtitle: string;
  pipelineTag: string;
  twinStatusTag: string;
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
  camDualHero: string;
  camWallWipe: string;
  camGamutMacro: string;
  camLutWarp: string;
  lightD65: string;
  lightTungsten: string;
  splitCompareBtn: string;
  viewportTitle: string;
  viewportSubtitle: string;
  viewportHint: string;
  layerSrgb: string;
  layerP3: string;
  layerRec2020: string;
  layerAcescg: string;
  layerLattice: string;
  layerPatches: string;
  layerBeam: string;
  scopesParadeTitle: string;
  scopesVectorTitle: string;
  scopesHistTitle: string;
  consoleTitle: string;
  consolePresets: string;
  consoleReset: string;
  wipeLabel: string;
  halationLabel: string;
  grainLabel: string;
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
  selectedPatchTitle: string;
  workbenchHeading: string;
  workbenchSub: string;
  sectionScopes: string;
  sectionChecker: string;
  sectionProbe: string;
  sectionExport: string;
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
  probeTitle: string;
  probeSub: string;
  probeAcescctTitle: string;
  probeLutTitle: string;
  probeLinearInput: string;
  probeAcescctOut: string;
  probeRoundtripErr: string;
  probeAp0Out: string;
  probeTrilinearOut: string;
  probeAnalyticalOut: string;
  probeInterpErr: string;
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
  exportDownloadQcPdf: string;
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
  shortcutCameras: string;
  shortcutPlayPause: string;
  shortcutResetCam: string;
  shortcutLanguage: string;
  shortcutToggleLegend: string;
  shortcutClose: string;
  directorLabel: string;
  directorAutoOn: string;
  directorAutoOff: string;
  docsLauncherLabel: string;
  docsLauncherTitle: string;
  tourStartLabel: string;
  tourActivePrefix: string;
  tourTitle: string;
  soundOffLabel: string;
  soundOnLabel: string;
  soundTitle: string;
  shortcutTour: string;
  shortcutSound: string;
  loadingStage: string;
}

export const TRANSLATIONS: Record<Lang, TranslationStrings> = {
  en: {
    brandTitle: "PRISM COLOR CINEMA",
    brandSubtitle: "Hollywood DI ACES 2.0 Mastering & 3D LUT Suite",
    pipelineTag: "AP0 / AP1 · ACEScct · OKLab",
    twinStatusTag: "DETERMINISTIC TWIN",
    targetSdr100: "SDR 100",
    targetHdr1000: "PQ 1000",
    targetHdr4000: "PQ 4000",
    kpiWorkingSpace: "WORKING GAMUT",
    kpiTargetDisplay: "ACES 2.0 ODT",
    kpiMeanDe00: "MEAN dE00",
    kpiMaxDe00: "MAX / P95",
    kpiAcesVolume: "ACEScg VOL",
    kpiClipCrush: "CLIP / CRUSH",
    kpiOogPatches: "OOG PATCHES",
    camDualHero: "DI Dual 58/42",
    camWallWipe: "4K Wall Macro",
    camGamutMacro: "OKLab Gamut",
    camLutWarp: "LUT Warp View",
    lightD65: "D65 Lighting",
    lightTungsten: "Tungsten Lighting",
    splitCompareBtn: "Split Compare",
    viewportTitle: "DI Mastering Darkroom & 3D OKLab Gamut Plinth",
    viewportSubtitle: "Curved 4K HDR wall (ACEScct Raw vs ACES 2.0) beside Fresnel OKLab hulls & 729-node LUT",
    viewportHint: "Drag orbit | Drag wipe | Click 24 patches | Ctrl+Scroll or +/- zoom",
    layerSrgb: "sRGB",
    layerP3: "Display P3",
    layerRec2020: "Rec.2020",
    layerAcescg: "ACEScg",
    layerLattice: "9x9x9 LUT",
    layerPatches: "Patches 24",
    layerBeam: "Film Gate",
    scopesParadeTitle: "RGB PARADE (IRE)",
    scopesVectorTitle: "OKLab VECTORSCOPE",
    scopesHistTitle: "LUMA HISTOGRAM",
    consoleTitle: "DI GRADING CONSOLE",
    consolePresets: "CINEMA LOOK PRESETS",
    consoleReset: "Reset",
    wipeLabel: "Split Wipe (Raw / ACES)",
    halationLabel: "35mm Halation",
    grainLabel: "Optical Grain",
    workingSpaceLabel: "Working Space",
    targetDisplayLabel: "Display Target",
    exposureLabel: "Exposure (EV)",
    temperatureLabel: "Kelvin Temp",
    tintLabel: "Tint (G / M)",
    contrastLabel: "Contrast (0.18)",
    saturationLabel: "Saturation",
    liftTitle: "LIFT",
    gammaTitle: "GAMMA",
    gainTitle: "GAIN",
    cdlSummaryTitle: "ASC-CDL v1.2 SOP + SAT",
    cdlSlope: "SLOPE",
    cdlOffset: "OFFSET",
    cdlPower: "POWER",
    cdlSat: "SAT",
    selectedPatchTitle: "SELECTED COLORCHECKER PATCH",
    workbenchHeading: "DI MASTERING DIAGNOSTICS & PRODUCTION LUT WORKBENCH",
    workbenchSub: "CIE 1931 chromaticity, ACES 2.0 tone scale, 24-patch CIEDE2000 audit, ACEScct & 33x33x33 .cube export",
    sectionScopes: "01 Scopes & HDR Tone Scale",
    sectionChecker: "02 ColorChecker CIEDE2000 QC",
    sectionProbe: "03 ACEScct & Trilinear LUT Probe",
    sectionExport: "04 33x33x33 .cube & A4 QC Export",
    cieChartTitle: "CIE 1931 xy Chromaticity Horseshoe & Gamut Triangles",
    cieChartSub: "Spectral locus 380-700nm, D65/D60 white points, and ColorChecker shift vectors",
    toneChartTitle: "ACES 2.0 Filmic S-Curve (SDR 100 vs HDR PQ 1000 / 4000)",
    toneChartSub: "Scene-referred linear EV (-6.5 to +10 EV) anchored at 18% middle gray",
    paradeChartTitle: "RGB Parade & Luminance Waveform Scope (IRE / PQ Signal)",
    paradeChartSub: "6-zone cinema calibration sweep reacting live to Lift / Gamma / Gain / CDL",
    checkerTitle: "24-Patch MacBeth ColorChecker Classic Lightbox",
    checkerSub: "Click any patch to isolate its 3D OKLab vector and CIEDE2000 perceptual audit",
    checkerRefVsGraded: "REF vs GRADED",
    checkerInspectorTitle: "Bradford D60/D65 Space Inspector",
    checkerBarTitle: "Per-Patch CIEDE2000 Perceptual Error Distribution",
    checkerCinemaLimit: "Cinema Ref (1.0)",
    checkerBroadcastLimit: "Broadcast Tol (2.0)",
    probeTitle: "ACEScct Log Transfer & .cube 3D LUT Trilinear Parity Probe",
    probeSub: "Verify AMPAS S-2016-001 ACEScct roundtrip, AP0/AP1 matrices, and 17x17x17 trilinear lookup",
    probeAcescctTitle: "AMPAS ACEScct + AP0 Matrix Roundtrip",
    probeLutTitle: "17x17x17 .cube Trilinear vs Analytical ACES 2.0",
    probeLinearInput: "AP1 Linear RGB",
    probeAcescctOut: "ACEScct Encoded",
    probeRoundtripErr: "Decode Roundtrip Error",
    probeAp0Out: "ACES2065-1 (AP0) RGB",
    probeTrilinearOut: "Trilinear .cube Output",
    probeAnalyticalOut: "Analytical ACES 2.0",
    probeInterpErr: "Max Channel Delta",
    exportTitle: "Iridas 3D .cube LUT, ASC-CDL XML & A4 DI QC Dossier",
    exportSub: "Generate spec-compliant 33x33x33 (35,937 entries) Red-fastest .cube LUT and XML CDL sidecar",
    exportLutTitle: "LUT Identifier / Title",
    exportResolution: "Cube Resolution",
    exportEntries: "3D LUT ENTRIES",
    exportChecksum: "CONTENT DIGEST",
    exportMeanShift: "MEAN RGB DELTA",
    exportClipped: "CLIPPED NODES",
    exportDownloadCube: "Download .cube",
    exportDownloadCdl: "Download .cdl",
    exportDownloadQcPdf: "Print A4 QC PDF",
    exportCopyCdl: "Copy XML",
    exportCopied: "Copied",
    exportCubePreviewTitle: "Iridas .cube Payload Preview (Red-Fastest Lattice)",
    exportCdlXmlTitle: "ASC-CDL v1.2 XML Sidecar (<ColorDecisionList>)",
    exportGamutTableTitle: "Gamut Area, CIE 1931 %, Pointer Coverage & 3D OKLab Volume",
    exportApiSyncBtn: "Verify Local FastAPI (:8000)",
    exportApiSyncIdle: "Deterministic TypeScript 1:1 Color Twin active (0ms offline parity)",
    exportApiSyncOk: "Verified 1:1 parity with local Python 3.12 FastAPI",
    exportApiSyncOffline: "FastAPI (:8000) offline; continuing on 1:1 TypeScript Color Twin",
    loadingPanel: "Loading DI mastering workbench...",
    fallbackViewportNote: "WebGL2 context unavailable on this device",
    inGamut: "IN GAMUT",
    outOfGamut: "OUT GAMUT",
    footerLine: "Prism Color Cinema v4.0 | ACES 2.0 AP0/AP1 + ACEScct + Bradford D60/D65 + OKLab + CIEDE2000 + 33x33x33 .cube",
    playTurntable: "PLAY",
    pauseTurntable: "PAUSE",
    fpsLabel: "FRAME",
    shortcutsTitle: "DI Shortcuts",
    shortcutCameras: "Switch 3D DI Cameras",
    shortcutPlayPause: "Play / Pause Gamut Spin",
    shortcutResetCam: "Reset DI 58/42 View",
    shortcutLanguage: "Switch EN / VI",
    shortcutToggleLegend: "Toggle Shortcuts",
    shortcutClose: "Close",
    directorLabel: "DI SUITE DIRECTOR",
    directorAutoOn: "Auto Cycle",
    directorAutoOff: "Manual",
    docsLauncherLabel: "Docs & Tech",
    docsLauncherTitle: "Open Project Dossier & User Guide",
    tourStartLabel: "Tour",
    tourActivePrefix: "Tour",
    tourTitle: "4-Stop Guided Cinematic Camera Tour (T)",
    soundOffLabel: "Sound: OFF",
    soundOnLabel: "Sound: ON",
    soundTitle: "Toggle Procedural DI Theater Foley (M)",
    shortcutTour: "Toggle 4-Stop Guided Tour",
    shortcutSound: "Toggle DI Theater Sound",
    loadingStage: "Initializing 3D DI Mastering Theater...",
  },
  vi: {
    brandTitle: "PRISM COLOR CINEMA",
    brandSubtitle: "Studio Ch\u1EC9nh M\u00E0u DI ACES 2.0 & LUT 3D",
    pipelineTag: "AP0 / AP1 · ACEScct · OKLab",
    twinStatusTag: "M\u00D4 PH\u1ECENG CHU\u1EA8N 1:1",
    targetSdr100: "SDR 100",
    targetHdr1000: "PQ 1000",
    targetHdr4000: "PQ 4000",
    kpiWorkingSpace: "KH\u00D4NG GIAN",
    kpiTargetDisplay: "\u0110\u1EA6U RA ODT",
    kpiMeanDe00: "TB dE00",
    kpiMaxDe00: "MAX / P95",
    kpiAcesVolume: "KH\u1ED0I AP1",
    kpiClipCrush: "CH\u00C1Y / B\u1EC6T",
    kpiOogPatches: "V\u01AF\u1EE2T GAMUT",
    camDualHero: "S\u00E2n Kh\u1EA5u 58/42",
    camWallWipe: "C\u1EADn C\u1EA3nh 4K",
    camGamutMacro: "Kh\u1ED1i OKLab",
    camLutWarp: "L\u01B0\u1EDBi LUT 3D",
    lightD65: "\u0110\u00E8n D65",
    lightTungsten: "\u0110\u00E8n Tungsten",
    splitCompareBtn: "So S\u00E1nh Wipe",
    viewportTitle: "Ph\u00F2ng T\u1ED1i Ch\u1EC9nh M\u00E0u DI & B\u1EC7 Gamut OKLab 3D",
    viewportSubtitle: "M\u00E0n 4K HDR cong (ACEScct Raw / ACES 2.0) c\u1EA1nh v\u1ECF th\u1EE7y tinh OKLab & l\u01B0\u1EDBi LUT 729 \u0111i\u1EC3m",
    viewportHint: "K\u00E9o xoay | K\u00E9o thanh Wipe | Ch\u1ECDn 24 \u00F4 m\u00E0u | Ctrl+Cu\u1ED9n ho\u1EB7c +/- thu ph\u00F3ng",
    layerSrgb: "sRGB",
    layerP3: "Display P3",
    layerRec2020: "Rec.2020",
    layerAcescg: "ACEScg",
    layerLattice: "L\u01B0\u1EDBi 9x9x9",
    layerPatches: "24 \u00D4 M\u00E0u",
    layerBeam: "Tia Chi\u1EBFu",
    scopesParadeTitle: "RGB PARADE (IRE)",
    scopesVectorTitle: "VECTORSCOPE OKLab",
    scopesHistTitle: "BI\u1EC2U \u0110\u1ED2 \u0110\u1ED8 S\u00C1NG",
    consoleTitle: "B\u00C0N CH\u1EC8NH M\u00C0U DI",
    consolePresets: "B\u1ED8 M\u00C0U \u0110I\u1EC6N \u1EA2NH",
    consoleReset: "\u0110\u1EB7t l\u1EA1i",
    wipeLabel: "Thanh Chia (Raw / ACES)",
    halationLabel: "Qu\u1EA7ng Phim 35mm",
    grainLabel: "H\u1EA1t Phim Quang H\u1ECDc",
    workingSpaceLabel: "Kh\u00F4ng gian m\u00E0u",
    targetDisplayLabel: "Chu\u1EA9n m\u00E0n h\u00ECnh",
    exposureLabel: "Ph\u01A1i s\u00E1ng (EV)",
    temperatureLabel: "Nhi\u1EC7t \u0111\u1ED9 (K)",
    tintLabel: "S\u1EAFc th\u00E1i (G/M)",
    contrastLabel: "T\u01B0\u01A1ng ph\u1EA3n",
    saturationLabel: "B\u00E3o h\u00F2a",
    liftTitle: "LIFT",
    gammaTitle: "GAMMA",
    gainTitle: "GAIN",
    cdlSummaryTitle: "ASC-CDL v1.2 SOP + SAT",
    cdlSlope: "SLOPE",
    cdlOffset: "OFFSET",
    cdlPower: "POWER",
    cdlSat: "SAT",
    selectedPatchTitle: "\u00D4 M\u00C0U COLORCHECKER \u0110ANG CH\u1ECCN",
    workbenchHeading: "B\u00C0N KI\u1EC2M \u0110\u1ECANH DI & XU\u1EA4T LUT CHU\u1EA8N S\u1EA2N XU\u1EA4T",
    workbenchSub: "S\u1EAFc \u0111\u1ED9 CIE 1931, \u0111\u01B0\u1EDDng cong ACES 2.0, ki\u1EC3m \u0111\u1ECBnh 24 \u00F4 CIEDE2000, ACEScct & xu\u1EA5t .cube 33x33x33",
    sectionScopes: "01 Bi\u1EC3u \u0110\u1ED3 & Tone Map HDR",
    sectionChecker: "02 Ki\u1EC3m \u0110\u1ECBnh 24 \u00D4 CIEDE2000",
    sectionProbe: "03 Ki\u1EC3m Th\u1EED ACEScct & N\u1ED9i Suy LUT",
    sectionExport: "04 Xu\u1EA5t .cube 33x33x33 & PDF A4",
    cieChartTitle: "Bi\u1EC3u \u0110\u1ED3 S\u1EAFc \u0110\u1ED9 CIE 1931 xy & Tam Gi\u00E1c Gamut",
    cieChartSub: "Qu\u1EF9 t\u00EDch ph\u1ED5 380-700nm, \u0111i\u1EC3m tr\u1EAFng D65/D60 v\u00E0 vector d\u1ECBch chuy\u1EC3n ColorChecker",
    toneChartTitle: "\u0110\u01B0\u1EDDng Cong ACES 2.0 (SDR 100 vs HDR PQ 1000 / 4000)",
    toneChartSub: "Tuy\u1EBFn t\u00EDnh EV (-6.5 \u0111\u1EBFn +10 EV) neo t\u1EA1i x\u00E1m chu\u1EA9n 18%",
    paradeChartTitle: "RGB Parade & Waveform \u0110\u1ED9 S\u00E1ng (IRE / T\u00EDn Hi\u1EC7u PQ)",
    paradeChartSub: "Qu\u00E9t hi\u1EC7u chu\u1EA9n 6 v\u00F9ng \u0111i\u1EC7n \u1EA3nh ph\u1EA3n h\u1ED3i tr\u1EF1c ti\u1EBFp theo Lift / Gamma / Gain",
    checkerTitle: "B\u1EA3ng \u0110\u00E8n 24 \u00D4 MacBeth ColorChecker Classic",
    checkerSub: "Nh\u1EA5p t\u1EEBng \u00F4 \u0111\u1EC3 c\u00F4 l\u1EADp vector OKLab 3D v\u00E0 sai l\u1EC7ch c\u1EA3m nh\u1EADn CIEDE2000",
    checkerRefVsGraded: "CHU\u1EA8N vs CH\u1EC8NH",
    checkerInspectorTitle: "Ph\u00E2n T\u00EDch Chuy\u1EC3n Kh\u00F4ng Gian Bradford",
    checkerBarTitle: "Ph\u00E2n B\u1ED1 Sai L\u1EC7ch CIEDE2000 Theo 24 \u00D4 M\u00E0u",
    checkerCinemaLimit: "Chu\u1EA9n \u0110i\u1EC7n \u1EA2nh (1.0)",
    checkerBroadcastLimit: "Chu\u1EA9n Ph\u00E1t S\u00F3ng (2.0)",
    probeTitle: "Ki\u1EC3m Th\u1EED Truy\u1EC1n T\u1EA3i ACEScct & N\u1ED9i Suy Tam Tuy\u1EBFn LUT 3D",
    probeSub: "\u0110\u1ED1i so\u00E1t kh\u1EE9 h\u1ED3i AMPAS S-2016-001 ACEScct, ma tr\u1EADn AP0/AP1 v\u00E0 b\u1EA3ng tra .cube 17x17x17",
    probeAcescctTitle: "Kh\u1EE9 H\u1ED3i ACEScct & Ma Tr\u1EADn AP0",
    probeLutTitle: "N\u1ED9i Suy Tam Tuy\u1EBFn .cube 17x17x17 vs ACES 2.0",
    probeLinearInput: "RGB Tuy\u1EBFn T\u00EDnh AP1",
    probeAcescctOut: "M\u00E3 H\u00F3a ACEScct",
    probeRoundtripErr: "Sai S\u1ED1 Kh\u1EE9 H\u1ED3i",
    probeAp0Out: "ACES2065-1 (AP0) RGB",
    probeTrilinearOut: "\u0110\u1EA7u Ra N\u1ED9i Suy .cube",
    probeAnalyticalOut: "Gi\u1EA3i T\u00EDch ACES 2.0",
    probeInterpErr: "\u0110\u1ED9 L\u1EC7ch K\u00EAnh T\u1ED1i \u0110a",
    exportTitle: "Xu\u1EA5t LUT 3D .cube Iridas, ASC-CDL XML & H\u1ED3 S\u01A1 QC A4",
    exportSub: "T\u1EA1o t\u1EC7p .cube 33x33x33 (35,937 \u0111i\u1EC3m, k\u00EAnh \u0110\u1ECF nhanh nh\u1EA5t) v\u00E0 t\u1EC7p XML CDL chu\u1EA9n DI",
    exportLutTitle: "T\u00EAn G\u1ECDi / Ti\u00EAu \u0110\u1EC1 LUT",
    exportResolution: "\u0110\u1ED9 Ph\u00E2n Gi\u1EA3i Cube",
    exportEntries: "S\u1ED0 \u0110I\u1EC2M LUT 3D",
    exportChecksum: "M\u00C3 KI\u1EC2M TO\u00C1N",
    exportMeanShift: "\u0110\u1ED8 L\u1EC6CH RGB TB",
    exportClipped: "\u0110I\u1EC2M C\u1EAET NG\u01AF\u1EE0NG",
    exportDownloadCube: "T\u1EA3i .cube",
    exportDownloadCdl: "T\u1EA3i .cdl XML",
    exportDownloadQcPdf: "In B\u00E1o C\u00E1o A4",
    exportCopyCdl: "Ch\u00E9p XML",
    exportCopied: "\u0110\u00E3 ch\u00E9p",
    exportCubePreviewTitle: "Xem Tr\u01B0\u1EDBc N\u1ED9i Dung Iridas .cube (K\u00EAnh \u0110\u1ECF Nhanh Nh\u1EA5t)",
    exportCdlXmlTitle: "T\u1EC7p K\u00E8m ASC-CDL v1.2 XML (<ColorDecisionList>)",
    exportGamutTableTitle: "Di\u1EC7n T\u00EDch Gamut, % CIE 1931, % Pointer & Th\u1EC3 T\u00EDch OKLab 3D",
    exportApiSyncBtn: "\u0110\u1ED1i So\u00E1t FastAPI (:8000)",
    exportApiSyncIdle: "\u0110ang ch\u1EA1y b\u1EA3n sao TypeScript 1:1 ngo\u1EA1i tuy\u1EBFn (0ms \u0111\u1ED9 tr\u1EC5)",
    exportApiSyncOk: "\u0110\u00E3 x\u00E1c th\u1EF1c kh\u1EDBp 1:1 v\u1EDBi m\u00E1y ch\u1EE7 Python 3.12 FastAPI",
    exportApiSyncOffline: "FastAPI (:8000) ngo\u1EA1i tuy\u1EBFn; ti\u1EBFp t\u1EE5c ch\u1EA1y b\u1EA3n sao TypeScript 1:1",
    loadingPanel: "\u0110ang t\u1EA3i b\u00E0n ki\u1EC3m \u0111\u1ECBnh DI...",
    fallbackViewportNote: "Thi\u1EBFt b\u1ECB kh\u00F4ng h\u1ED7 tr\u1EE3 ng\u1EEF c\u1EA3nh WebGL2",
    inGamut: "TRONG GAMUT",
    outOfGamut: "V\u01AF\u1EE2T GAMUT",
    footerLine: "Prism Color Cinema v4.0 | ACES 2.0 AP0/AP1 + ACEScct + Bradford D60/D65 + OKLab + CIEDE2000 + .cube 33x33x33",
    playTurntable: "CH\u1EA0Y",
    pauseTurntable: "D\u1EEANG",
    fpsLabel: "NH\u1ECAP",
    shortcutsTitle: "Ph\u00EDm T\u1EAFt DI",
    shortcutCameras: "Chuy\u1EC3n G\u00F3c M\u00E1y 3D",
    shortcutPlayPause: "Ch\u1EA1y / D\u1EEBng Xoay Gamut",
    shortcutResetCam: "\u0110\u1EB7t L\u1EA1i G\u00F3c 58/42",
    shortcutLanguage: "\u0110\u1ED5i EN / VI",
    shortcutToggleLegend: "\u1EA8n / Hi\u1EC7n Ph\u00EDm T\u1EAFt",
    shortcutClose: "\u0110\u00F3ng",
    directorLabel: "\u0110\u1EA0O DI\u1EC4N PH\u00D2NG DI",
    directorAutoOn: "T\u1EF1 \u0110\u1ED9ng",
    directorAutoOff: "Th\u1EE7 C\u00F4ng",
    docsLauncherLabel: "T\u00E0i Li\u1EC7u D\u1EF1 \u00C1n",
    docsLauncherTitle: "M\u1EDF T\u00E0i Li\u1EC7u K\u1EF9 Thu\u1EADt & H\u01B0\u1EDBng D\u1EABn",
    tourStartLabel: "Tour 3D",
    tourActivePrefix: "Tour",
    tourTitle: "Chuy\u1EBFn Tham Quan 4 G\u00F3c M\u00E1y \u0110i\u1EC7n \u1EA2nh (T)",
    soundOffLabel: "\u00C2m Thanh: T\u1EAET",
    soundOnLabel: "\u00C2m Thanh: B\u1EACT",
    soundTitle: "B\u1EADt / T\u1EAFt \u00C2m Thanh Ph\u00F2ng Chi\u1EBFu DI (M)",
    shortcutTour: "B\u1EADt / T\u1EAFt Tour 4 G\u00F3c M\u00E1y",
    shortcutSound: "B\u1EADt / T\u1EAFt \u00C2m Thanh DI",
    loadingStage: "\u0110ang kh\u1EDFi t\u1EA1o R\u1EA1p Ch\u1EC9nh M\u00E0u DI 3D...",
  },
};
