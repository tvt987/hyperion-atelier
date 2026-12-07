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
  workbenchTabs: {
    spectral: string;
    kalman: string;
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
    presetConnectome: string;
    presetCutaway: string;
    presetTopDown: string;
    lightingDaylight: string;
    lightingDarkfield: string;
    legendLow: string;
    legendMid: string;
    legendHigh: string;
    selectedSensor: string;
    lobe: string;
    erd: string;
    alphaPwr: string;
    impedance: string;
    dragHint: string;
    injectArtifact: string;
    clearArtifact: string;
    artifactActive: string;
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
  kalman: {
    title: string;
    subtitle: string;
    targetDirection: string;
    kalmanGainVel: string;
    trajectoryMse: string;
    mseReduction: string;
    endpointErr: string;
    targetAcquired: string;
    targetMissed: string;
    spikeTitle: string;
    spikeSubtitle: string;
    arraySites: string;
    meanSnr: string;
    madFloor: string;
    popItr: string;
    butterTitle: string;
    butterSubtitle: string;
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
    printReport: string;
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
    tour: string;
    sound: string;
    language: string;
    toggleLegend: string;
    close: string;
  };
  tour: {
    btnIdle: string;
    btnActivePrefix: string;
    nextStop: string;
    ariaLabel: string;
    cancelHint: string;
    stops: {
      surgical_robot: string;
      motor_cortex: string;
      bionic_hand: string;
      studio_overview: string;
    };
  };
  audio: {
    soundOff: string;
    soundOn: string;
    ariaLabel: string;
  };
  director: {
    ariaLabel: string;
    eyebrow: string;
    autoOn: string;
    autoOff: string;
    phases: {
      spike_listen: string;
      kalman_decode: string;
      bionic_grasp: string;
      closed_loop: string;
    };
    status: {
      spike_listen: string;
      kalman_decode: string;
      bionic_grasp: string;
      closed_loop: string;
    };
  };
  docs: {
    launcherLabel: string;
    eyebrow: string;
    modalTitle: string;
    tabsAriaLabel: string;
    tocTitle: string;
    copyLabel: string;
    copiedLabel: string;
    closeLabel: string;
  };
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  en: {
    appTitle: "CORTEX NEURO BCI",
    appSubtitle: "64-Ch 10-10 EEG, 1024-Ch Cortical Micro-Threads & Kalman Decoder",
    montageBadge: "64-CH EEG | 1024-TH",
    dspOnline: "DETERMINISTIC TWIN",
    tabs: {
      cortical: "01 3D Cortex",
      spectral: "02 Spectral FFT",
      decoders: "03 CSP & P300",
      calibration: "04 BIDS Export",
    },
    workbenchTabs: {
      spectral: "Spectral FFT & 64-Ch",
      kalman: "Kalman & 1024-Ch Spikes",
      decoders: "Motor CSP & P300",
      calibration: "Impedance & BIDS",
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
      bciThroughput: "BCI Wolpaw ITR",
      decoderAccuracy: "Decoder Acc",
    },
    viewport: {
      title: "Zurich 3D Cortical Observatory",
      subtitle: "Sculpted Gyri/Sulci Cortex, 64-Ch 10-10 Cap & White-Matter Connectome",
      presetCortex: "HERO",
      presetMotor: "MOTOR C3/C4",
      presetConnectome: "X-RAY",
      presetCutaway: "CUTAWAY",
      presetTopDown: "TOP 10-10",
      lightingDaylight: "DAYLIGHT",
      lightingDarkfield: "DARK-FIELD",
      legendLow: "Baseline",
      legendMid: "Rhythmic",
      legendHigh: "ERD / P300 Peak",
      selectedSensor: "Selected Lead",
      lobe: "Region",
      erd: "Mu ERD",
      alphaPwr: "Alpha Power",
      impedance: "Impedance",
      dragHint: "Drag orbit · Ctrl+Scroll or +/- zoom · Click lead",
      injectArtifact: "Inject Hum Fault",
      clearArtifact: "Clear Lead Fault",
      artifactActive: "FAULT 50/60Hz",
      fallbackTitle: "2D Cortical Topography Projection (SVG Fallback)",
      fallbackSubtitle: "WebGL unavailable — live 64-channel 10-10 dipole projection active",
      playSim: "PLAY",
      pauseSim: "PAUSE",
      fpsLabel: "FRAME TELEMETRY",
    },
    controls: {
      paradigmConsole: "Cortical Acquisition Console",
      mentalState: "BCI Task Paradigm",
      dspFilters: "Zero-Phase RBJ Biquad Chain",
      filtersOn: "0.5-45 Hz + Notch ON",
      filtersOff: "Raw Unfiltered EEG",
      notchFreq: "Powerline Notch",
      bandpassRange: "Bandpass High",
      noiseLevel: "EMG / Thermal Noise",
      lineNoise: "Mains Hum Level",
      activeArcs: "White-Matter Tracts",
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
      channelTableSubtitle: "Click any lead to inspect or inject 50/60 Hz artifact live in 3D",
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
      statusWarning: "FAULT",
    },
    kalman: {
      title: "2D ReFIT-Kalman Prosthetic Cursor Decoder",
      subtitle: "Closed-loop state-space velocity filter vs raw neural firing integration",
      targetDirection: "Prosthetic Reach Target",
      kalmanGainVel: "Kalman Velocity Gain",
      trajectoryMse: "Kalman Trajectory MSE",
      mseReduction: "MSE Suppression",
      endpointErr: "Endpoint Error",
      targetAcquired: "TARGET LOCKED",
      targetMissed: "DRIFT",
      spikeTitle: "1024-Ch Micro-Thread Spike Sorting & SNR",
      spikeSubtitle: "64 polymer threads x 16 cortical sites · 20 kHz extracellular unit isolation",
      arraySites: "Active Sites",
      meanSnr: "Mean Unit SNR",
      madFloor: "Quiroga MAD Floor",
      popItr: "8-Target Array ITR",
      butterTitle: "2nd-Order Butterworth IIR & Zero-Phase Response",
      butterSubtitle: "Exact bilinear transfer magnitude |H(f)| across clinical passband & notch",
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
      impedanceSubtitle: "Ag/AgCl dry-cup electrode contact audit (clinical threshold <= 12 kOhm)",
      goodChannels: "Optimal Leads",
      warningChannels: "Fault / Elevated Z",
      referenceScheme: "Reference Montage",
      bidsTitle: "BIDS v1.9.0, EDF+ & Clinical Sign-Off Export",
      bidsSubtitle: "Generate interoperable sidecar JSON, TSV tables, SHA-256 & A4 calibration sheet",
      subjectId: "Subject ID",
      sessionId: "Session ID",
      taskName: "BIDS Task Paradigm",
      downloadJson: "Download _eeg.json",
      downloadChannels: "Download _channels.tsv",
      downloadEvents: "Download _events.tsv",
      printReport: "Print A4 Clinical PDF",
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
      engineNote: "Cortex Neuro BCI v4.0 — Deterministic FastAPI + TypeScript 1:1 Clinical Neuro-DSP Twin",
      standardsNote: "International 10-10 Montage | 1024-Ch Micro-Threads | BIDS v1.9.0 | Strict OWASP CSP",
    },
    shortcuts: {
      title: "Studio Shortcuts",
      tabs: "Switch Workbench Lab",
      playPause: "Play / Pause Waves",
      resetCam: "Reset 3D Camera",
      tour: "4-Stop Guided Tour",
      sound: "Toggle BCI Sound",
      language: "Toggle EN / VI",
      toggleLegend: "Toggle Legend",
      close: "Close",
    },
    tour: {
      btnIdle: "Tour",
      btnActivePrefix: "Tour",
      nextStop: "Next",
      ariaLabel: "4-Stop Guided Cinematic Camera Tour",
      cancelHint: "Drag orbit to exit tour",
      stops: {
        surgical_robot: "01 6-DOF Micro-Thread Surgical Robot & Spike Console",
        motor_cortex: "02 Motor Cortex Gyri & 1024-Ch Micro-Threads",
        bionic_hand: "03 Bionic Prosthetic Hand & Haptic Sphere",
        studio_overview: "04 Full Neuro-BCI Robotics Studio Overview",
      },
    },
    audio: {
      soundOff: "Sound: OFF",
      soundOn: "Sound: ON",
      ariaLabel: "Procedural Cortical BCI Foley Audio",
    },
    director: {
      ariaLabel: "Living Neuro-BCI Activity Choreography",
      eyebrow: "NEURO-BIONIC LOOP",
      autoOn: "AUTO ON",
      autoOff: "AUTO OFF",
      phases: {
        spike_listen: "01 Spike Listen",
        kalman_decode: "02 Kalman Decode",
        bionic_grasp: "03 Bionic Grasp",
        closed_loop: "04 Closed-Loop",
      },
      status: {
        spike_listen: "6-DOF ROBOT MICRO-THREAD ALIGN · 1024-CH SPIKE LISTEN",
        kalman_decode: "KALMAN VELOCITY DECODE · OPTICAL TRACK & EMG SUPPRESS",
        bionic_grasp: "BIONIC PROSTHETIC HAND GRASP · HAPTIC SPHERE LOCK",
        closed_loop: "12MS CLOSED-LOOP LOCK · EMERALD HAPTIC RETURN",
      },
    },
    docs: {
      launcherLabel: "Docs & Tech",
      eyebrow: "ENGINEERING DOSSIER",
      modalTitle: "Cortex Neuro BCI Documentation Dossier",
      tabsAriaLabel: "Project documentation chapters",
      tocTitle: "Quick Section Jump",
      copyLabel: "Copy MD",
      copiedLabel: "Copied",
      closeLabel: "Close",
    },
  },
  vi: {
    appTitle: "CORTEX NEURO BCI",
    appSubtitle: "EEG 64 Kênh 10-10, Mảng Vi Sợi 1024 Kênh & Giải Mã Kalman",
    montageBadge: "64 KÊNH | 1024 VI SỢI",
    dspOnline: "BỘ SONG SINH DSP",
    tabs: {
      cortical: "01 Vỏ Não 3D",
      spectral: "02 Phổ FFT",
      decoders: "03 CSP & P300",
      calibration: "04 Xuất BIDS",
    },
    workbenchTabs: {
      spectral: "Phổ FFT & 64 Kênh",
      kalman: "Kalman & Xung 1024 Kênh",
      decoders: "Vận Động CSP & P300",
      calibration: "Trở Kháng & BIDS",
    },
    states: {
      rest: "Nghỉ Alpha",
      left_hand: "Tay Trái MI",
      right_hand: "Tay Phải MI",
      p300_target: "Xung P300",
      focus_gamma: "Tập Trung Gamma",
    },
    kpis: {
      signalQuality: "Chất Lượng",
      notchRejection: "Khử Lưới Điện",
      dominantRhythm: "Sóng Chủ Đạo",
      peakAlpha: "Đỉnh Alpha",
      corticalMarker: "Chỉ Dấu Vỏ Não",
      impedanceMean: "Trở Kháng TB",
      bciThroughput: "Tốc Độ ITR",
      decoderAccuracy: "Chính Xác",
    },
    viewport: {
      title: "Đài Quan Sát Vỏ Não 3D Zurich",
      subtitle: "Hồi Rãnh Vỏ Não 3D, Mũ 64 Kênh 10-10 & Mạng Chất Trắng",
      presetCortex: "TOÀN CẢNH",
      presetMotor: "VẬN ĐỘNG",
      presetConnectome: "X-QUANG",
      presetCutaway: "MẶT CẮT",
      presetTopDown: "TRÊN XUỐNG",
      lightingDaylight: "BAN NGÀY",
      lightingDarkfield: "TRƯỜNG TỐI",
      legendLow: "Nền",
      legendMid: "Nhịp Sóng",
      legendHigh: "Đỉnh ERD / P300",
      selectedSensor: "Điện Cực Chọn",
      lobe: "Vùng Não",
      erd: "Suy Giảm Mu",
      alphaPwr: "Công Suất Alpha",
      impedance: "Trở Kháng",
      dragHint: "Kéo xoay · Ctrl+Cuộn hoặc +/- thu phóng · Bấm điện cực",
      injectArtifact: "Tiêm Nhiễu 50/60Hz",
      clearArtifact: "Gỡ Nhiễu Kênh",
      artifactActive: "LỖI NHIỄU 50/60Hz",
      fallbackTitle: "Chiếu Địa Hình Vỏ Não 2D (Dự Phòng SVG)",
      fallbackSubtitle: "WebGL không khả dụng — bản đồ lưỡng cực 64 kênh đang chạy",
      playSim: "CHẠY",
      pauseSim: "DỪNG",
      fpsLabel: "NHỊP KHUNG HÌNH",
    },
    controls: {
      paradigmConsole: "Bảng Điều Khiển Thu Nhận",
      mentalState: "Tác Vụ BCI Mô Phỏng",
      dspFilters: "Bộ Lọc RBJ Không Trễ Pha",
      filtersOn: "0.5-45 Hz + Notch BẬT",
      filtersOff: "EEG Thô Chưa Lọc",
      notchFreq: "Tần Số Notch",
      bandpassRange: "Cắt Trên Thông Dải",
      noiseLevel: "Nhiễu EMG / Nhiệt",
      lineNoise: "Nhiễu Điện Lưới",
      activeArcs: "Tuyến Chất Trắng",
      arcRoute: "Tuyến",
      arcBand: "Dải",
      arcStrength: "Đồng Bộ",
      bandSummary: "Công Suất Phổ Toàn Cục",
      seedLabel: "Mã Phiên",
      randomizeSeed: "Phiên Mới",
    },
    spectral: {
      waveformTitle: "Dải Sóng EEG Lâm Sàng 8 Chuyển Đạo",
      waveformSubtitle: "Tín hiệu microvolt lọc không trễ pha trên các điện cực chuẩn 10-20",
      scaleLabel: "Tỉ Lệ: 50 uV / ô | 256 Hz",
      psdTitle: "Mật Độ Phổ Công Suất Welch FFT (0.5 - 80 Hz)",
      psdSubtitle: "Biến đổi FFT 256 điểm cửa sổ Hann chồng lấp 50% (Delta đến Gamma)",
      filteredTrace: "Phổ Đã Lọc",
      rawTrace: "Phổ Thô",
      notchMarker: "Notch",
      bandBreakdown: "Phân Rã 5 Dải Sóng Lâm Sàng",
      channelTableTitle: "Ma Trận Thông Số 64 Điện Cực Quốc Tế 10-10",
      channelTableSubtitle: "Bấm điện cực để xem hoặc tiêm nhiễu 50/60 Hz trực tiếp trên mô hình 3D",
      filterAll: "Tất Cả 64",
      colChannel: "Kênh",
      colLobe: "Thùy",
      colHemi: "Bán Cầu",
      colRms: "RMS (uV)",
      colAlpha: "Alpha (uV2)",
      colBeta: "Beta (uV2)",
      colErd: "ERD (%)",
      colImpedance: "Z (kOhm)",
      colStatus: "Trạng Thái",
      statusGood: "TỐT",
      statusWarning: "NHIỄU",
    },
    kalman: {
      title: "Bộ Giải Mã Con Trỏ Giả Lập ReFIT-Kalman 2D",
      subtitle: "Lọc vận tốc trạng thái vòng kín so với tích phân tín hiệu thần kinh thô",
      targetDirection: "Hướng Đích Tay Giả",
      kalmanGainVel: "Hệ Số Lợi Kalman",
      trajectoryMse: "Sai Số MSE Quỹ Đạo",
      mseReduction: "Giảm Sai Số MSE",
      endpointErr: "Lệch Điểm Đích",
      targetAcquired: "KHÓA ĐÍCH",
      targetMissed: "TRÔI LỆCH",
      spikeTitle: "Phân Loại Xung Thần Kinh Vi Sợi 1024 Kênh",
      spikeSubtitle: "64 vi sợi polymer x 16 điểm đo · Tách đơn vị ngoại bào 20 kHz",
      arraySites: "Điểm Đo Hoạt Động",
      meanSnr: "SNR Trung Bình",
      madFloor: "Ngưỡng Nhiễu MAD",
      popItr: "ITR Mảng 8 Hướng",
      butterTitle: "Đáp Ứng Tần Số Butterworth Bậc 2 & Không Trễ Pha",
      butterSubtitle: "Hàm truyền song tuyến |H(f)| trên dải thông lâm sàng và bộ lọc Notch",
    },
    decoders: {
      cspTitle: "Bộ Giải Mã Tưởng Tượng Vận Động CSP (8 Kênh)",
      cspSubtitle: "Phân tích ERD/ERS đối bên C3/C4 bằng bộ giải trị riêng Jacobi 8x8",
      intendedTask: "Tác Vụ Mục Tiêu",
      trialDuration: "Thời Lượng Thử",
      predictedClass: "Lớp Giải Mã",
      matchPass: "KHỚP LỚP",
      matchMiss: "LỆCH LỚP",
      lateralityIndex: "Chỉ Số Đối Bên",
      c3Erd: "ERD Trái C3",
      c4Erd: "ERD Phải C4",
      classProbabilities: "Xác Suất Hậu Nghiệm",
      cspWeightsTitle: "Trọng Số Không Gian CSP (FC3-CP4)",
      colWeightLeft: "W(Tay Trái)",
      colWeightRight: "W(Tay Phải)",
      wolpawItr: "Tốc Độ ITR",
      p300Title: "Bảng Đánh Vần P300 Farwell-Donchin 6x6",
      p300Subtitle: "Chọn ký tự mục tiêu bất kỳ để kích hoạt trung bình hóa ERP và giải mã",
      matrixHint: "Hàng và cột nổi bật thể hiện điểm bộ lọc khớp P300 cao nhất",
      flashReps: "Số Lần Nháy (K)",
      soaMs: "Chu Kỳ Nháy SOA",
      targetChar: "Mục Tiêu",
      decodedChar: "Giải Mã",
      peakLatency: "Độ Trễ P300",
      peakAmplitude: "Biên Độ (Pz)",
      snrLabel: "SNR ERP",
      selectionTime: "Thời Gian Chọn",
      erpChartTitle: "Đường Cong Điện Thế Gợi P300 (-200 ms đến +800 ms)",
      erpChartSubtitle: "Xung P300 vùng đỉnh Pz/CPz khi có kích thích mục tiêu so với nền",
      erpTarget: "Mục Tiêu",
      erpNonTarget: "Nền",
      erpWindow: "Cửa Sổ P300 (+250..+400 ms)",
      spelledBuffer: "Chuỗi Đã Đánh Vần",
      appendDecoded: "Thêm Ký Tự",
      clearBuffer: "Xóa",
    },
    calibration: {
      impedanceTitle: "Bản Đồ Trở Kháng Mũ Điện Cực 64 Kênh",
      impedanceSubtitle: "Kiểm tra tiếp xúc điện cực khô Ag/AgCl (ngưỡng lâm sàng <= 12 kOhm)",
      goodChannels: "Kênh Đạt Chuẩn",
      warningChannels: "Kênh Lỗi / Cao",
      referenceScheme: "Chuẩn Tham Chiếu",
      bidsTitle: "Xuất Dữ Liệu BIDS v1.9.0, EDF+ & Phiếu Lâm Sàng",
      bidsSubtitle: "Tạo sidecar JSON, bảng kênh TSV, mã kiểm tra SHA-256 & phiếu hiệu chuẩn A4",
      subjectId: "Mã Đối Tượng",
      sessionId: "Mã Phiên Đo",
      taskName: "Tác Vụ BIDS",
      downloadJson: "Tải _eeg.json",
      downloadChannels: "Tải _channels.tsv",
      downloadEvents: "Tải _events.tsv",
      printReport: "In Phiếu Lâm Sàng A4",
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
      engineNote: "Cortex Neuro BCI v4.0 — Bộ Song Sinh DSP Lâm Sàng FastAPI + TypeScript 1:1",
      standardsNote: "Chuẩn 10-10 Quốc Tế | Vi Sợi 1024 Kênh | BIDS v1.9.0 | Bảo Mật OWASP CSP",
    },
    shortcuts: {
      title: "Phím Tắt Studio",
      tabs: "Chuyển Mô-Đun Phòng Lab",
      playPause: "Chạy / Dừng Sóng",
      resetCam: "Đặt Lại Góc Nhìn 3D",
      tour: "Tham Quan 4 Góc Nhìn",
      sound: "Bật / Tắt Âm Thanh BCI",
      language: "Đổi Ngôn Ngữ EN / VI",
      toggleLegend: "Ẩn / Hiện Phím Tắt",
      close: "Đóng",
    },
    tour: {
      btnIdle: "Tour 3D",
      btnActivePrefix: "Tour",
      nextStop: "Tiếp",
      ariaLabel: "Tham Quan Camera 3D 4 Điểm Dừng",
      cancelHint: "Kéo xoay để thoát tour",
      stops: {
        surgical_robot: "01 Robot Vi Sợi 6-DOF & Trạm Xung Thần Kinh",
        motor_cortex: "02 Vỏ Não Vận Động & Mảng Vi Sợi 1024 Kênh",
        bionic_hand: "03 Bàn Tay Sinh Học & Cầu Xúc Giác Vòng Kín",
        studio_overview: "04 Toàn Cảnh Đài Quan Sát Robot Neuro-BCI",
      },
    },
    audio: {
      soundOff: "Âm Thanh: TẮT",
      soundOn: "Âm Thanh: BẬT",
      ariaLabel: "Âm Thanh Sinh Học Mô Phỏng BCI",
    },
    director: {
      ariaLabel: "Đạo Diễn Vòng Kín Thần Kinh - Tay Sinh Học",
      eyebrow: "VÒNG KÍN BCI",
      autoOn: "TỰ ĐỘNG BẬT",
      autoOff: "TỰ ĐỘNG TẮT",
      phases: {
        spike_listen: "01 Thu Tín Hiệu Nơ-ron",
        kalman_decode: "02 Giải Mã Ý Định Vận Động",
        bionic_grasp: "03 Điều Khiển Tay Sinh Học",
        closed_loop: "04 Vòng Kín Phản Hồi 12ms",
      },
      status: {
        spike_listen: "ROBOT 6-DOF CĂN CHỈNH VI SỢI · THU XUNG 1024 KÊNH",
        kalman_decode: "GIẢI MÃ KALMAN · ĐỊNH VỊ QUANG HỌC & KHỬ NHIỄU EMG",
        bionic_grasp: "TAY SINH HỌC NẮM CẦU XÚC GIÁC · KHÓA LỰC NGÓN",
        closed_loop: "KHÓA VÒNG KÍN 12MS · PHẢN HỒI XÚC GIÁC NGỌC LỤC BẢO",
      },
    },
    docs: {
      launcherLabel: "Tài Liệu & Công Nghệ",
      eyebrow: "HỒ SƠ KỸ THUẬT DỰ ÁN",
      modalTitle: "Hồ Sơ Tài Liệu Cortex Neuro BCI",
      tabsAriaLabel: "Các mục tài liệu dự án",
      tocTitle: "Mục Lục Nhanh",
      copyLabel: "Sao chép MD",
      copiedLabel: "Đã chép",
      closeLabel: "Đóng",
    },
  },
};
