export type Lang = "en" | "vi";

export interface Translations {
  appTitle: string;
  appSubtitle: string;
  montageBadge: string;
  dspOnline: string;
  tabs: {
    cortical: string;
    spectral: string;
    decoders: string;
    calibration: string;
  };
  states: {
    rest: string;
    left_hand: string;
    right_hand: string;
    p300_target: string;
    focus_gamma: string;
  };
  kpis: {
    signalQuality: string;
    notchRejection: string;
    dominantRhythm: string;
    peakAlpha: string;
    corticalMarker: string;
    impedanceMean: string;
    bciThroughput: string;
    decoderAccuracy: string;
  };
  viewport: {
    title: string;
    subtitle: string;
    presetCortex: string;
    presetMotor: string;
    presetTopDown: string;
    legendLow: string;
    legendMid: string;
    legendHigh: string;
    selectedSensor: string;
    lobe: string;
    erd: string;
    alphaPwr: string;
    impedance: string;
    dragHint: string;
    fallbackTitle: string;
    fallbackSubtitle: string;
    playSim: string;
    pauseSim: string;
    fpsLabel: string;
  };
  controls: {
    paradigmConsole: string;
    mentalState: string;
    dspFilters: string;
    filtersOn: string;
    filtersOff: string;
    notchFreq: string;
    bandpassRange: string;
    noiseLevel: string;
    lineNoise: string;
    activeArcs: string;
    arcRoute: string;
    arcBand: string;
    arcStrength: string;
    bandSummary: string;
    seedLabel: string;
    randomizeSeed: string;
  };
  spectral: {
    waveformTitle: string;
    waveformSubtitle: string;
    scaleLabel: string;
    psdTitle: string;
    psdSubtitle: string;
    filteredTrace: string;
    rawTrace: string;
    notchMarker: string;
    bandBreakdown: string;
    channelTableTitle: string;
    channelTableSubtitle: string;
    filterAll: string;
    colChannel: string;
    colLobe: string;
    colHemi: string;
    colRms: string;
    colAlpha: string;
    colBeta: string;
    colErd: string;
    colImpedance: string;
    colStatus: string;
    statusGood: string;
    statusWarning: string;
  };
  decoders: {
    cspTitle: string;
    cspSubtitle: string;
    intendedTask: string;
    trialDuration: string;
    predictedClass: string;
    matchPass: string;
    matchMiss: string;
    lateralityIndex: string;
    c3Erd: string;
    c4Erd: string;
    classProbabilities: string;
    cspWeightsTitle: string;
    colWeightLeft: string;
    colWeightRight: string;
    wolpawItr: string;
    p300Title: string;
    p300Subtitle: string;
    matrixHint: string;
    flashReps: string;
    soaMs: string;
    targetChar: string;
    decodedChar: string;
    peakLatency: string;
    peakAmplitude: string;
    snrLabel: string;
    selectionTime: string;
    erpChartTitle: string;
    erpChartSubtitle: string;
    erpTarget: string;
    erpNonTarget: string;
    erpWindow: string;
    spelledBuffer: string;
    appendDecoded: string;
    clearBuffer: string;
  };
  calibration: {
    impedanceTitle: string;
    impedanceSubtitle: string;
    goodChannels: string;
    warningChannels: string;
    referenceScheme: string;
    bidsTitle: string;
    bidsSubtitle: string;
    subjectId: string;
    sessionId: string;
    taskName: string;
    downloadJson: string;
    downloadChannels: string;
    downloadEvents: string;
    edfHeaderTitle: string;
    checksumLabel: string;
    eventsTitle: string;
    colOnset: string;
    colDuration: string;
    colTrialType: string;
    colCode: string;
    sidecarPreview: string;
  };
  bands: {
    delta: string;
    theta: string;
    alpha: string;
    beta: string;
    gamma: string;
  };
  footer: {
    engineNote: string;
    standardsNote: string;
  };
  shortcuts: {
    title: string;
    tabs: string;
    playPause: string;
    resetCam: string;
    language: string;
    toggleLegend: string;
    close: string;
  };
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  en: {
    appTitle: "CORTEX NEURO BCI",
    appSubtitle: "64-Channel EEG DSP, 3D Cortical Topography & P300 Speller",
    montageBadge: "64-CH 10-10 | 256 Hz",
    dspOnline: "DSP TWIN READY",
    tabs: {
      cortical: "01 3D Cortical Map",
      spectral: "02 Spectral FFT & Channels",
      decoders: "03 Motor Imagery & P300",
      calibration: "04 Calibration & Export",
    },
    states: {
      rest: "Resting Alpha",
      left_hand: "Left Hand MI",
      right_hand: "Right Hand MI",
      p300_target: "P300 Oddball",
      focus_gamma: "Focus Gamma",
    },
    kpis: {
      signalQuality: "Signal Quality",
      notchRejection: "Notch Rejection",
      dominantRhythm: "Dominant Band",
      peakAlpha: "Peak Alpha",
      corticalMarker: "Cortical Marker",
      impedanceMean: "Mean Impedance",
      bciThroughput: "CSP / P300 ITR",
      decoderAccuracy: "Decoder Accuracy",
    },
    viewport: {
      title: "3D Cortical Scalp Topography",
      subtitle: "64 International 10-10 Electrodes & Inter-Hemispheric Neural Arcs",
      presetCortex: "CORTEX",
      presetMotor: "MOTOR STRIP",
      presetTopDown: "TOP-DOWN",
      legendLow: "Baseline (Teal)",
      legendMid: "Rhythmic (Violet)",
      legendHigh: "ERD / P300 Burst (Coral)",
      selectedSensor: "Selected Lead",
      lobe: "Region",
      erd: "Mu ERD",
      alphaPwr: "Alpha Power",
      impedance: "Impedance",
      dragHint: "Orbit / Scroll to inspect 64-ch cap",
      fallbackTitle: "2D Cortical Topography Projection (SVG Fallback)",
      fallbackSubtitle: "WebGL unavailable — live 64-channel 10-10 dipole projection active",
      playSim: "PLAY",
      pauseSim: "PAUSE",
      fpsLabel: "FRAME TELEMETRY",
    },
    controls: {
      paradigmConsole: "Acquisition & Paradigm Console",
      mentalState: "Cortical Mental State",
      dspFilters: "Zero-Phase DSP Filter Chain",
      filtersOn: "0.5-45 Hz + Notch ON",
      filtersOff: "Raw Unfiltered EEG",
      notchFreq: "Powerline Notch",
      bandpassRange: "Bandpass High Cutoff",
      noiseLevel: "Sensor / EMG Noise",
      lineNoise: "Mains Hum Injection",
      activeArcs: "Active Cortical Connectivity Arcs",
      arcRoute: "Pathway",
      arcBand: "Band",
      arcStrength: "Coherence",
      bandSummary: "Global Spectral Bandpower",
      seedLabel: "Epoch Seed",
      randomizeSeed: "New Epoch",
    },
    spectral: {
      waveformTitle: "8-Lead Clinical EEG Waveform Strip",
      waveformSubtitle: "Zero-phase filtered microvolt traces across canonical 10-20 leads",
      scaleLabel: "Calibration: 50 uV / div | 256 Hz",
      psdTitle: "Welch FFT Power Spectral Density (0.5 - 80 Hz)",
      psdSubtitle: "Hann-windowed 256-pt FFT with 50% overlap (Delta through Gamma)",
      filteredTrace: "Filtered PSD",
      rawTrace: "Unfiltered Raw PSD",
      notchMarker: "Notch",
      bandBreakdown: "Clinical Bandpower Decomposition",
      channelTableTitle: "64-Channel International 10-10 Telemetry Matrix",
      channelTableSubtitle: "Per-electrode RMS amplitude, Mu/Beta power, ERD%, and Ag/AgCl impedance",
      filterAll: "All 64",
      colChannel: "Lead",
      colLobe: "Lobe",
      colHemi: "Hemi",
      colRms: "RMS (uV)",
      colAlpha: "Alpha (uV2)",
      colBeta: "Beta (uV2)",
      colErd: "ERD (%)",
      colImpedance: "Z (kOhm)",
      colStatus: "Status",
      statusGood: "GOOD",
      statusWarning: "CHECK",
    },
    decoders: {
      cspTitle: "Motor Imagery CSP Decoder (Ramoser 8-Ch)",
      cspSubtitle: "Contralateral C3/C4 Mu & Beta ERD/ERS with 8x8 Jacobi eigensolver",
      intendedTask: "Intended Imagery Cue",
      trialDuration: "Trial Window",
      predictedClass: "Decoded Class",
      matchPass: "DECODE MATCH",
      matchMiss: "CLASS DRIFT",
      lateralityIndex: "Laterality Index",
      c3Erd: "C3 Left Motor ERD",
      c4Erd: "C4 Right Motor ERD",
      classProbabilities: "Class Posterior Probabilities",
      cspWeightsTitle: "CSP Spatial Filter Weights (FC3-CP4)",
      colWeightLeft: "W(Left MI)",
      colWeightRight: "W(Right MI)",
      wolpawItr: "Wolpaw ITR",
      p300Title: "Farwell-Donchin 6x6 P300 Oddball Speller",
      p300Subtitle: "Click any target symbol to trigger coherent ERP averaging & decoding",
      matrixHint: "Highlighted row & column reflect maximum P300 matched-filter scores",
      flashReps: "Flash Repetitions (K)",
      soaMs: "Stimulus SOA",
      targetChar: "Target",
      decodedChar: "Decoded",
      peakLatency: "P300 Latency",
      peakAmplitude: "P300 Peak (Pz)",
      snrLabel: "ERP SNR",
      selectionTime: "Selection Time",
      erpChartTitle: "P300 Evoked Potential Curve (-200 ms to +800 ms)",
      erpChartSubtitle: "Centroparietal Pz/CPz target oddball burst vs non-target baseline",
      erpTarget: "Target Oddball",
      erpNonTarget: "Non-Target",
      erpWindow: "P300 Window (+250..+400 ms)",
      spelledBuffer: "Spelled Output Stream",
      appendDecoded: "Append Symbol",
      clearBuffer: "Clear",
    },
    calibration: {
      impedanceTitle: "64-Channel Cap Impedance Topography",
      impedanceSubtitle: "Ag/AgCl wet-gel electrode contact audit (clinical threshold <= 12 kOhm)",
      goodChannels: "Optimal Leads",
      warningChannels: "Elevated Impedance",
      referenceScheme: "Reference Montage",
      bidsTitle: "BIDS v1.9.0 & EDF+ Clinical Metadata Exporter",
      bidsSubtitle: "Generate interoperable neuroimaging sidecars, TSV tables & SHA-256 digest",
      subjectId: "Subject ID",
      sessionId: "Session ID",
      taskName: "BIDS Task Paradigm",
      downloadJson: "Download _eeg.json",
      downloadChannels: "Download _channels.tsv",
      downloadEvents: "Download _events.tsv",
      edfHeaderTitle: "EDF+ Technical Header Summary",
      checksumLabel: "SHA-256 Integrity Digest",
      eventsTitle: "BIDS Stimulus Event Markers",
      colOnset: "Onset (s)",
      colDuration: "Duration (s)",
      colTrialType: "Trial Type",
      colCode: "Code",
      sidecarPreview: "BIDS _eeg.json Sidecar Preview",
    },
    bands: {
      delta: "Delta (0.5-4 Hz)",
      theta: "Theta (4-8 Hz)",
      alpha: "Alpha / Mu (8-13 Hz)",
      beta: "Beta (13-30 Hz)",
      gamma: "Gamma (30-80 Hz)",
    },
    footer: {
      engineNote: "Cortex Neuro BCI v3.0 — Deterministic Python FastAPI + TypeScript 1:1 DSP Twin",
      standardsNote: "International 10-10 Montage | BIDS v1.9.0 | Strict OWASP CSP",
    },
    shortcuts: {
      title: "Studio Shortcuts",
      tabs: "Switch Clinical Views",
      playPause: "Play / Pause Pulses",
      resetCam: "Reset 3D Camera",
      language: "Toggle EN / VI",
      toggleLegend: "Toggle Legend",
      close: "Close",
    },
  },
  vi: {
    appTitle: "CORTEX NEURO BCI",
    appSubtitle: "Xử Lý Tín Hiệu EEG 64 Kênh, Bản Đồ Vỏ Não 3D & Bộ Đánh Vần P300",
    montageBadge: "64 KÊNH 10-10 | 256 Hz",
    dspOnline: "BỘ DSP SẴN SÀNG",
    tabs: {
      cortical: "01 Bản Đồ Vỏ Não 3D",
      spectral: "02 Phổ FFT & 64 Kênh",
      decoders: "03 Tưởng Tượng Vận Động & P300",
      calibration: "04 Hiệu Chuẩn & Xuất BIDS",
    },
    states: {
      rest: "Nghỉ Alpha",
      left_hand: "Tay Trái MI",
      right_hand: "Tay Phải MI",
      p300_target: "Kích Thích P300",
      focus_gamma: "Tập Trung Gamma",
    },
    kpis: {
      signalQuality: "Chất Lượng Tín Hiệu",
      notchRejection: "Khử Nhiễu Lưới Điện",
      dominantRhythm: "Dải Sóng Chủ Đạo",
      peakAlpha: "Đỉnh Alpha",
      corticalMarker: "Chỉ Dấu Vỏ Não",
      impedanceMean: "Trở Kháng TB",
      bciThroughput: "Tốc Độ ITR (CSP/P300)",
      decoderAccuracy: "Độ Chính Xác Giải Mã",
    },
    viewport: {
      title: "Bản Đồ Địa Hình Vỏ Não 3D",
      subtitle: "64 Điện Cực Chuẩn 10-10 Quốc Tế & Cung Liên Kết Liên Bán Cầu",
      presetCortex: "VỎ NÃO",
      presetMotor: "DẢI VẬN ĐỘNG",
      presetTopDown: "TỪ TRÊN XUỐNG",
      legendLow: "Nền (Xanh Ngọc)",
      legendMid: "Nhịp Sinh Học (Tím)",
      legendHigh: "Xung ERD / P300 (Đỏ San Hô)",
      selectedSensor: "Điện Cực Đang Chọn",
      lobe: "Vùng Não",
      erd: "Suy Giảm Mu ERD",
      alphaPwr: "Công Suất Alpha",
      impedance: "Trở Kháng",
      dragHint: "Kéo xoay / Cuộn phóng to mũ 64 kênh",
      fallbackTitle: "Chiếu Địa Hình Vỏ Não 2D (Dự Phòng SVG)",
      fallbackSubtitle: "WebGL không khả dụng — kích hoạt bản đồ lưỡng cực 64 kênh 10-10",
      playSim: "CHẠY",
      pauseSim: "TẠM DỪNG",
      fpsLabel: "NHỊP KHUNG HÌNH",
    },
    controls: {
      paradigmConsole: "Bảng Điều Khiển Thu Nhận & Tác Vụ",
      mentalState: "Trạng Thái Vỏ Não Mô Phỏng",
      dspFilters: "Chuỗi Bộ Lọc DSP Không Trễ Pha",
      filtersOn: "Lọc 0.5-45 Hz + Notch BẬT",
      filtersOff: "Tín Hiệu EEG Thô Chưa Lọc",
      notchFreq: "Tần Số Lọc Notch",
      bandpassRange: "Ngưỡng Cắt Trên Thông Dải",
      noiseLevel: "Nhiễu Cảm Biến / Cơ EMG",
      lineNoise: "Biên Độ Nhiễu Điện Lưới",
      activeArcs: "Cung Kết Nối Thần Kinh Đang Phát",
      arcRoute: "Tuyến Kết Nối",
      arcBand: "Dải Sóng",
      arcStrength: "Độ Đồng Bộ",
      bandSummary: "Công Suất Phổ Toàn Cục",
      seedLabel: "Mã Phiên Đo",
      randomizeSeed: "Phiên Mới",
    },
    spectral: {
      waveformTitle: "Dải Sóng EEG Lâm Sàng 8 Chuyển Đạo",
      waveformSubtitle: "Tín hiệu microvolt lọc không trễ pha trên các điện cực chuẩn 10-20",
      scaleLabel: "Tỉ Lệ Chuẩn: 50 uV / ô | 256 Hz",
      psdTitle: "Mật Độ Phổ Công Suất Welch FFT (0.5 - 80 Hz)",
      psdSubtitle: "Biến đổi FFT 256 điểm cửa sổ Hann chồng lấp 50% (Delta đến Gamma)",
      filteredTrace: "Phổ Đã Lọc",
      rawTrace: "Phổ Thô Chưa Lọc",
      notchMarker: "Lọc Notch",
      bandBreakdown: "Phân Rã Công Suất 5 Dải Sóng Lâm Sàng",
      channelTableTitle: "Ma Trận Thông Số 64 Điện Cực Quốc Tế 10-10",
      channelTableSubtitle: "Biên độ RMS, công suất Alpha/Beta, ERD% và trở kháng Ag/AgCl từng kênh",
      filterAll: "Tất Cả 64",
      colChannel: "Kênh",
      colLobe: "Thùy Não",
      colHemi: "Bán Cầu",
      colRms: "RMS (uV)",
      colAlpha: "Alpha (uV2)",
      colBeta: "Beta (uV2)",
      colErd: "ERD (%)",
      colImpedance: "Z (kOhm)",
      colStatus: "Trạng Thái",
      statusGood: "TỐT",
      statusWarning: "KIỂM TRA",
    },
    decoders: {
      cspTitle: "Bộ Giải Mã Tưởng Tượng Vận Động CSP (8 Kênh)",
      cspSubtitle: "Phân tích ERD/ERS đối bên C3/C4 bằng bộ giải trị riêng Jacobi 8x8",
      intendedTask: "Tác Vụ Tưởng Tượng Mục Tiêu",
      trialDuration: "Thời Lượng Phiên Thử",
      predictedClass: "Lớp Giải Mã Được",
      matchPass: "GIẢI MÃ KHỚP",
      matchMiss: "LỆCH PHÂN LỚP",
      lateralityIndex: "Chỉ Số Đối Bên",
      c3Erd: "ERD Vận Động Trái C3",
      c4Erd: "ERD Vận Động Phải C4",
      classProbabilities: "Xác Suất Hậu Nghiệm Các Lớp",
      cspWeightsTitle: "Trọng Số Bộ Lọc Không Gian CSP (FC3-CP4)",
      colWeightLeft: "W(Tay Trái)",
      colWeightRight: "W(Tay Phải)",
      wolpawItr: "Tốc Độ Truyền Tin ITR",
      p300Title: "Bảng Đánh Vần P300 Farwell-Donchin 6x6",
      p300Subtitle: "Chọn ký tự mục tiêu bất kỳ để kích hoạt trung bình hóa ERP và giải mã",
      matrixHint: "Hàng và cột nổi bật thể hiện điểm bộ lọc khớp P300 cao nhất",
      flashReps: "Số Lần Nháy Trung Bình (K)",
      soaMs: "Khoảng Cách Kích Thích SOA",
      targetChar: "Mục Tiêu",
      decodedChar: "Giải Mã",
      peakLatency: "Độ Trễ Đỉnh P300",
      peakAmplitude: "Biên Độ Đỉnh (Pz)",
      snrLabel: "Tỉ Số SNR ERP",
      selectionTime: "Thời Gian Chọn",
      erpChartTitle: "Đường Cong Điện Thế Gợi P300 (-200 ms đến +800 ms)",
      erpChartSubtitle: "Xung P300 vùng đỉnh Pz/CPz khi có kích thích mục tiêu so với nền",
      erpTarget: "Mục Tiêu Oddball",
      erpNonTarget: "Không Mục Tiêu",
      erpWindow: "Cửa Sổ P300 (+250..+400 ms)",
      spelledBuffer: "Chuỗi Ký Tự Đã Đánh Vần",
      appendDecoded: "Thêm Ký Tự",
      clearBuffer: "Xóa",
    },
    calibration: {
      impedanceTitle: "Bản Đồ Trở Kháng Mũ Điện Cực 64 Kênh",
      impedanceSubtitle: "Kiểm tra tiếp xúc điện cực gel ướt Ag/AgCl (ngưỡng lâm sàng <= 12 kOhm)",
      goodChannels: "Kênh Đạt Chuẩn",
      warningChannels: "Trở Kháng Cao",
      referenceScheme: "Chuẩn Tham Chiếu",
      bidsTitle: "Xuất Siêu Dữ Liệu Lâm Sàng BIDS v1.9.0 & EDF+",
      bidsSubtitle: "Tạo tệp sidecar JSON, bảng kênh TSV, sự kiện TSV và mã kiểm tra SHA-256",
      subjectId: "Mã Đối Tượng",
      sessionId: "Mã Phiên Đo",
      taskName: "Tên Tác Vụ BIDS",
      downloadJson: "Tải _eeg.json",
      downloadChannels: "Tải _channels.tsv",
      downloadEvents: "Tải _events.tsv",
      edfHeaderTitle: "Tóm Tắt Tiêu Đề Kỹ Thuật EDF+",
      checksumLabel: "Mã Toàn Vẹn SHA-256",
      eventsTitle: "Mốc Sự Kiện Kích Thích BIDS",
      colOnset: "Thời Điểm (s)",
      colDuration: "Độ Dài (s)",
      colTrialType: "Loại Sự Kiện",
      colCode: "Mã",
      sidecarPreview: "Xem Trước Tệp BIDS _eeg.json",
    },
    bands: {
      delta: "Delta (0.5-4 Hz)",
      theta: "Theta (4-8 Hz)",
      alpha: "Alpha / Mu (8-13 Hz)",
      beta: "Beta (13-30 Hz)",
      gamma: "Gamma (30-80 Hz)",
    },
    footer: {
      engineNote: "Cortex Neuro BCI v3.0 — Bộ Song Sinh DSP Python FastAPI + TypeScript 1:1",
      standardsNote: "Chuẩn 10-10 Quốc Tế | BIDS v1.9.0 | Bảo Mật OWASP CSP Nghiêm Ngặt",
    },
    shortcuts: {
      title: "Phím Tắt Studio",
      tabs: "Chuyển Thẻ Lâm Sàng",
      playPause: "Chạy / Tạm Dừng Xung",
      resetCam: "Đặt Lại Góc Nhìn 3D",
      language: "Đổi Ngôn Ngữ EN / VI",
      toggleLegend: "Ẩn / Hiện Bảng Phím",
      close: "Đóng",
    },
  },
};
