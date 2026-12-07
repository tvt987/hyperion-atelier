export type Lang = "en" | "vi";

export interface TranslationCatalog {
  brandTitle: string;
  brandSubtitle: string;
  versionTag: string;
  header: {
    langToggle: string;
    shortcutsBtn: string;
    docsBtn: string;
    liveApiMode: string;
    twinMode: string;
    stragglerAlert: string;
    failoverProtected: string;
    kpiBusBw: string;
    kpiStepLat: string;
    kpiEttr: string;
    kpiMfu: string;
    kpiCostPerM: string;
    expandLeft: string;
    collapseLeft: string;
    expandRight: string;
    collapseRight: string;
  };
  shortcuts: {
    title: string;
    close: string;
    panelsDesc: string;
    spaceDesc: string;
    cutawayDesc: string;
    thermalDesc: string;
    resetDesc: string;
    langDesc: string;
    legendDesc: string;
    escDesc: string;
  };
  viewport: {
    sceneTitle: string;
    camSuperpod: string;
    camBladeMacro: string;
    camNvswitch: string;
    camRingFlow: string;
    camCdu: string;
    lightCryo: string;
    lightThermal: string;
    lightService: string;
    cutawayBtn: string;
    play: string;
    pause: string;
    resetCam: string;
    fpsLabel: string;
    pickHint: string;
    legendCopper: string;
    legendCyan: string;
    legendEmerald: string;
    legendCrimson: string;
    fallbackTitle: string;
    fallbackBody: string;
  };
  livingWorld: {
    barLabel: string;
    phase1: string;
    phase2: string;
    phase3: string;
    phase4: string;
    autoCycleOn: string;
    autoCycleOff: string;
    tourBtn: string;
    tourActivePrefix: string;
    soundOff: string;
    soundOn: string;
    status1: string;
    status2: string;
    status3: string;
    status4: string;
  };
  hierarchy: {
    title: string;
    subtitle: string;
    racksHeading: string;
    opticsHeading: string;
    cdusHeading: string;
    cduStatus: string;
    activeFaults: string;
    cleanState: string;
    hotSpareTag: string;
    clickBladeHint: string;
  };
  flamegraph: {
    title: string;
    subtitle: string;
    algoRing: string;
    algoTree: string;
    algoNvls: string;
    stepLabel: string;
    seedLabel: string;
    lastCkpt: string;
    rollbackLoss: string;
    barrierStall: string;
    autoPlayStep: string;
    pauseStep: string;
    phaseCompute: string;
    phaseTp: string;
    phaseBubble: string;
    phaseDp: string;
    phaseStall: string;
    phaseDrain: string;
  };
  inspector: {
    tabChaos: string;
    tabCollectives: string;
    tabPolicy: string;
    tabFinops: string;
    tabExport: string;
    expandWide: string;
    compactDock: string;
  };
  chaos: {
    title: string;
    subtitle: string;
    selectedBlade: string;
    selectedLink: string;
    junctionTemp: string;
    coolantDelta: string;
    hbmUsage: string;
    nvlinkLanes: string;
    bladePower: string;
    faultStatus: string;
    injectThermal: string;
    injectOptic: string;
    injectXid79: string;
    clearFault: string;
    resetAllFaults: string;
    autoFailoverLabel: string;
    autoFailoverOn: string;
    autoFailoverOff: string;
    toggleLinkFlap: string;
    clearLinkFlap: string;
    berLabel: string;
    linkRateLabel: string;
    activeFaultRegistry: string;
    noActiveFaults: string;
    focusMacroBtn: string;
  };
  collectives: {
    title: string;
    subtitle: string;
    gpuCount: string;
    messageSize: string;
    interconnect: string;
    nvlinkDomain: string;
    railOptimized: string;
    ecnCongestion: string;
    enabled: string;
    disabled: string;
    ringCardTitle: string;
    treeCardTitle: string;
    nvlsCardTitle: string;
    recommendedBadge: string;
    totalLatency: string;
    busBandwidth: string;
    effectiveRail: string;
    speedupDelta: string;
    chartTitle: string;
    ringSeries: string;
    treeSeries: string;
    nvlsSeries: string;
    sync3dAlgo: string;
  };
  policy: {
    title: string;
    subtitle: string;
    staticTitle: string;
    failoverTitle: string;
    ettrGain: string;
    mfuDelta: string;
    savedGpuHrs: string;
    savedUsdDay: string;
    recoverySpeedup: string;
    goodputEttr: string;
    tailAmplification: string;
    recoveryTime: string;
    stragglerSlowdown: string;
    opticalFlaps: string;
    ckptInterval: string;
    ckptMode: string;
    ckptAsync: string;
    ckptSync: string;
    youngDalyOpt: string;
    curveTitle: string;
    asyncSeries: string;
    syncSeries: string;
    applyFailoverBtn: string;
    applyStaticBtn: string;
  };
  finops: {
    title: string;
    subtitle: string;
    presetLabel: string;
    modelSize: string;
    tpLabel: string;
    ppLabel: string;
    dpLabel: string;
    cpLabel: string;
    microBatches: string;
    seqLength: string;
    targetTokens: string;
    gpuRate: string;
    fp8Toggle: string;
    overlapToggle: string;
    costPerMillion: string;
    stragglerWasteDay: string;
    clusterHourly: string;
    totalRunCost: string;
    vramFootprint: string;
    powerDraw: string;
    frontierTitle: string;
    paretoTag: string;
    diagnoses: {
      TP_SPILLS_OVER_RDMA: string;
      HBM_CAPACITY_EXCEEDED: string;
      PIPELINE_BUBBLE_BOUND: string;
      DP_ALLREDUCE_BOUND: string;
      COMPUTE_OPTIMAL_BALANCED: string;
    };
  };
  exportPanel: {
    title: string;
    subtitle: string;
    clusterNameLabel: string;
    sanitizedNote: string;
    fileEnv: string;
    fileSlurm: string;
    fileVolcano: string;
    fileManifest: string;
    copyBtn: string;
    copiedBtn: string;
    downloadBtn: string;
    csvBtn: string;
    auditBtn: string;
    auditModalTitle: string;
    printPdfBtn: string;
    closeBtn: string;
  };
}

export const TRANSLATIONS: Record<Lang, TranslationCatalog> = {
  en: {
    brandTitle: "NEXUS GPU RAYCLUSTER",
    brandSubtitle: "NVL72 Liquid-Cooled SuperPOD NOC War-Room & AI Fabric Twin",
    versionTag: "v4.0 SUPERPOD NOC",
    header: {
      langToggle: "VI",
      shortcutsBtn: "Keys (?)",
      docsBtn: "Docs & Tech",
      liveApiMode: "LIVE API",
      twinMode: "DETERMINISTIC TWIN",
      stragglerAlert: "BARRIER STALL",
      failoverProtected: "AUTO-DRAIN ARMED",
      kpiBusBw: "BusBW",
      kpiStepLat: "Collective",
      kpiEttr: "ETTR",
      kpiMfu: "MFU",
      kpiCostPerM: "$/1M Tok",
      expandLeft: "Show Topology",
      collapseLeft: "Hide Topology",
      expandRight: "Show Inspector",
      collapseRight: "Hide Inspector",
    },
    shortcuts: {
      title: "NOC War-Room Keyboard Shortcuts",
      close: "Close (Esc)",
      panelsDesc: "Switch right workbench inspector (1-5)",
      spaceDesc: "Pause / resume 3D optical collective packets",
      cutawayDesc: "Toggle 3D NVL72 Thermal Cutaway & open doors",
      thermalDesc: "Cycle Cryo-Ops / Thermal-IR / Service-Bay lighting",
      resetDesc: "Reset camera smoothly to SuperPOD overview",
      langDesc: "Toggle English / Vietnamese interface",
      legendDesc: "Open or close this shortcuts overlay",
      escDesc: "Dismiss open modals",
    },
    viewport: {
      sceneTitle: "NVL72 Cryo-Copper SuperPOD Hall (72 Compute Blades)",
      camSuperpod: "SuperPOD",
      camBladeMacro: "Macro",
      camNvswitch: "NVSwitch",
      camRingFlow: "Spine",
      camCdu: "CDU",
      lightCryo: "Cryo-Ops",
      lightThermal: "Thermal-IR",
      lightService: "Light Mode",
      cutawayBtn: "Cutaway",
      play: "Play",
      pause: "Pause",
      resetCam: "Reset",
      fpsLabel: "LIVE",
      pickHint: "Click any blade, rack, or optic arc",
      legendCopper: "NVLink5 1.8TB/s",
      legendCyan: "IB-XDR Spine",
      legendEmerald: "CDU & Spare",
      legendCrimson: "89C / XID-79",
      fallbackTitle: "NVL72 SuperPOD Telemetry Schematic",
      fallbackBody: "WebGL context unavailable; deterministic 72-blade telemetry remains active.",
    },
    livingWorld: {
      barLabel: "LIVE STAGE",
      phase1: "01 Tensor Train",
      phase2: "02 Ring AllReduce",
      phase3: "03 Hot-Spare Swap",
      phase4: "04 99.4% Goodput",
      autoCycleOn: "Auto-Cycle",
      autoCycleOff: "Manual",
      tourBtn: "Tour",
      tourActivePrefix: "Tour",
      soundOff: "Sound: OFF",
      soundOn: "Sound: ON",
      status1: "Blade-swapper robot & IR drone patrolling NVL72 | CDU 24.5 C",
      status2: "Overhead copper-cyan bus surging Ring AllReduce | CDU boost",
      status3: "Gantry robot swapping R2-B11 89C blade -> Cold Spare | IR lock",
      status4: "Emerald 99.4% Goodput Lock crowned | Autonomous hall nominal",
    },
    hierarchy: {
      title: "SuperPOD Topology",
      subtitle: "4x NVL72 Racks | 72 Blades",
      racksHeading: "NVL72 Compute Racks",
      opticsHeading: "InfiniBand XDR Links",
      cdusHeading: "Liquid Cooling CDUs",
      cduStatus: "2x 120kW CDU Active | Supply 24.5 C",
      activeFaults: "faults",
      cleanState: "NOMINAL",
      hotSpareTag: "HOT-SPARE",
      clickBladeHint: "Select any thermal cell to slide blade out in 3D",
    },
    flamegraph: {
      title: "Live NCCL Collective Trace Flamegraph & Step Replay",
      subtitle: "Synced to 3D optical fabric packets and hardware barrier stalls",
      algoRing: "Ring AllReduce",
      algoTree: "Double-Binary Tree",
      algoNvls: "Hierarchical NVLS",
      stepLabel: "Training Step",
      seedLabel: "Seed",
      lastCkpt: "Last Ckpt",
      rollbackLoss: "Rollback Loss",
      barrierStall: "Barrier Stall",
      autoPlayStep: "Replay",
      pauseStep: "Hold",
      phaseCompute: "GEMM Compute",
      phaseTp: "NVLink5 TP",
      phaseBubble: "1F1B Bubble",
      phaseDp: "DP Collective",
      phaseStall: "Barrier Stall",
      phaseDrain: "Auto-Drain",
    },
    inspector: {
      tabChaos: "Blade",
      tabCollectives: "NCCL",
      tabPolicy: "Compare",
      tabFinops: "FinOps",
      tabExport: "Export",
      expandWide: "Expand",
      compactDock: "Dock",
    },
    chaos: {
      title: "3D Hardware Inspector & Chaos Injector",
      subtitle: "Direct fault injection on clicked NVL72 blade or InfiniBand XDR optic link",
      selectedBlade: "Inspected GPU Blade",
      selectedLink: "Inspected Optical Link",
      junctionTemp: "Junction Temp",
      coolantDelta: "Coolant Delta-T",
      hbmUsage: "HBM3e Footprint",
      nvlinkLanes: "NVLink 5.0 Lanes",
      bladePower: "Blade Power Draw",
      faultStatus: "Hardware State",
      injectThermal: "Inject Thermal 89 C",
      injectOptic: "Inject Optic Flap",
      injectXid79: "Inject HBM XID-79",
      clearFault: "Clear Blade Fault",
      resetAllFaults: "Clear All Faults",
      autoFailoverLabel: "Hot-Spare Auto-Failover Drain",
      autoFailoverOn: "ARMED - HOT-SPARE REROUTE",
      autoFailoverOff: "OFF - STATIC BARRIER STALL",
      toggleLinkFlap: "Inject Link Flap",
      clearLinkFlap: "Stabilize Optic Link",
      berLabel: "Optical BER",
      linkRateLabel: "Effective Link Rate",
      activeFaultRegistry: "Active Cluster Faults",
      noActiveFaults: "All 72 blades and 4 spine links nominal",
      focusMacroBtn: "Zoom Blade Macro",
    },
    collectives: {
      title: "NCCL Ring vs Tree vs NVLS Collective Lab",
      subtitle: "Alpha-beta hierarchical latency and bus-bandwidth crossover solver",
      gpuCount: "Cluster Scale (GPUs)",
      messageSize: "Gradient Bucket (MB)",
      interconnect: "Inter-Node RDMA Fabric",
      nvlinkDomain: "Intra-Node NVLink Domain",
      railOptimized: "Rail-Optimized Fat-Tree",
      ecnCongestion: "ECN / PFC Congestion",
      enabled: "Enabled",
      disabled: "Disabled",
      ringCardTitle: "Ring AllReduce",
      treeCardTitle: "Double-Binary Tree",
      nvlsCardTitle: "Hierarchical NVLS",
      recommendedBadge: "OPTIMAL",
      totalLatency: "Step Latency",
      busBandwidth: "BusBW",
      effectiveRail: "Effective RDMA Rail",
      speedupDelta: "Ring/Tree Gain",
      chartTitle: "Latency vs Scale (8 -> 4,096 GPUs)",
      ringSeries: "Ring",
      treeSeries: "DB-Tree",
      nvlsSeries: "NVLS+SHARP",
      sync3dAlgo: "Active 3D Collective",
    },
    policy: {
      title: "Auto-Failover Drain vs Static Barrier A/B Lab",
      subtitle: "Quantified ETTR goodput, effective MFU, and daily GPU-hour savings",
      staticTitle: "Policy A: Static Barrier",
      failoverTitle: "Policy B: Auto-Failover Drain",
      ettrGain: "ETTR Goodput Gain",
      mfuDelta: "Effective MFU Lift",
      savedGpuHrs: "Saved GPU-Hrs / Day",
      savedUsdDay: "Saved Budget / Day",
      recoverySpeedup: "MTTR Speedup",
      goodputEttr: "Goodput ETTR",
      tailAmplification: "Tail Amplification",
      recoveryTime: "Recovery MTTR",
      stragglerSlowdown: "Straggler Severity (%)",
      opticalFlaps: "Optic Flaps / Hr",
      ckptInterval: "Checkpoint Cadence (Min)",
      ckptMode: "Checkpoint Backend",
      ckptAsync: "Async In-Memory (DRAM/NVMe)",
      ckptSync: "Sync Blocking NFS / Lustre",
      youngDalyOpt: "Young-Daly Optimal",
      curveTitle: "Young-Daly ETTR Curve (Async vs Sync NFS)",
      asyncSeries: "Async In-Memory",
      syncSeries: "Sync NFS",
      applyFailoverBtn: "Arm Auto-Failover in 3D",
      applyStaticBtn: "Switch to Static Barrier",
    },
    finops: {
      title: "AI Training FinOps & 4D Parallelism Solver",
      subtitle: "Cost-Goodput Pareto frontier ($/1M tokens) for 70B / 405B / 1T MoE runs",
      presetLabel: "Foundation Model Preset",
      modelSize: "Model Params (B)",
      tpLabel: "TP",
      ppLabel: "PP",
      dpLabel: "DP",
      cpLabel: "CP (Ring-Attn)",
      microBatches: "Micro-Batches",
      seqLength: "Context Length",
      targetTokens: "Training Budget (T Tokens)",
      gpuRate: "GPU Rate ($/hr)",
      fp8Toggle: "FP8 Tensor Engine",
      overlapToggle: "Async Comm Overlap",
      costPerMillion: "Cost / 1M Tokens",
      stragglerWasteDay: "Straggler Waste / Day",
      clusterHourly: "Cluster Burn / Hr",
      totalRunCost: "Total Run Budget",
      vramFootprint: "HBM3e / GPU",
      powerDraw: "Facility Power (PUE 1.12)",
      frontierTitle: "Cost-Goodput Pareto Frontier ($/1M Tok vs Tok/s)",
      paretoTag: "PARETO OPTIMAL",
      diagnoses: {
        TP_SPILLS_OVER_RDMA: "CRITICAL: TP exceeds NVLink domain and spills onto RDMA",
        HBM_CAPACITY_EXCEEDED: "CRITICAL: Sharded state exceeds GPU HBM capacity",
        PIPELINE_BUBBLE_BOUND: "WARNING: 1F1B pipeline bubble >14% - raise micro-batches",
        DP_ALLREDUCE_BOUND: "NOTICE: DP AllReduce dominates comm - enable overlap",
        COMPUTE_OPTIMAL_BALANCED: "OPTIMAL: Balanced 4D sharding inside NVLink domain",
      },
    },
    exportPanel: {
      title: "Production Cluster Manifests & A4 Audit",
      subtitle: "Shell-sanitized Slurm sbatch, NCCL env, VolcanoJob YAML & audit dossier",
      clusterNameLabel: "Sanitized Cluster Identifier",
      sanitizedNote: "Strict ASCII [A-Za-z0-9_-] sanitization enforced.",
      fileEnv: "nccl.env",
      fileSlurm: "slurm.sbatch",
      fileVolcano: "volcano.yaml",
      fileManifest: "manifest.json",
      copyBtn: "Copy",
      copiedBtn: "Copied",
      downloadBtn: "Download",
      csvBtn: "CSV (UTF-8 BOM)",
      auditBtn: "A4 Audit Report",
      auditModalTitle: "NEXUS SUPERPOD A4 ARCHITECTURE & FINOPS AUDIT",
      printPdfBtn: "Print / Save PDF",
      closeBtn: "Close",
    },
  },
  vi: {
    brandTitle: "NEXUS GPU RAYCLUSTER",
    brandSubtitle: "Trung Tâm Tác Chiến NOC SuperPOD NVL72 Làm Mát Chất Lỏng & Bản Sao Số AI",
    versionTag: "v4.0 SUPERPOD NOC",
    header: {
      langToggle: "EN",
      shortcutsBtn: "Phím tắt (?)",
      docsBtn: "Tài Liệu",
      liveApiMode: "API TRỰC TIẾP",
      twinMode: "BẢN SAO XÁC ĐỊNH",
      stragglerAlert: "NGHẼN RÀO CHẮN",
      failoverProtected: "TỰ ĐỘNG CÔ LẬP BẬT",
      kpiBusBw: "BusBW",
      kpiStepLat: "Đồng Bộ",
      kpiEttr: "ETTR",
      kpiMfu: "MFU",
      kpiCostPerM: "$/1M Tok",
      expandLeft: "Hiện Cấu Trúc",
      collapseLeft: "Ẩn Cấu Trúc",
      expandRight: "Hiện Thanh Công Cụ",
      collapseRight: "Ẩn Thanh Công Cụ",
    },
    shortcuts: {
      title: "Phím Tắt Phòng Tác Chiến NOC",
      close: "Đóng (Esc)",
      panelsDesc: "Chuyển phân hệ kỹ thuật bên phải (1-5)",
      spaceDesc: "Tạm dừng / tiếp tục luồng gói tin quang 3D",
      cutawayDesc: "Bật / tắt Mặt Cắt Nhiệt 3D NVL72 & mở cửa tủ",
      thermalDesc: "Chuyển ánh sáng Cryo-Ops / Nhiệt Hồng Ngoại / Bảo Trì",
      resetDesc: "Đưa góc quay về tổng quan SuperPOD mượt mà",
      langDesc: "Chuyển đổi Tiếng Anh / Tiếng Việt",
      legendDesc: "Mở hoặc đóng bảng phím tắt",
      escDesc: "Đóng hộp thoại đang mở",
    },
    viewport: {
      sceneTitle: "Phòng Máy SuperPOD NVL72 Cryo-Copper (72 Blade GPU)",
      camSuperpod: "Tổng Quan",
      camBladeMacro: "Cận Blade",
      camNvswitch: "NVSwitch",
      camRingFlow: "Trục Quang",
      camCdu: "Vòng CDU",
      lightCryo: "Cryo-Ops",
      lightThermal: "Thermal-IR",
      lightService: "Sáng Trắng",
      cutawayBtn: "Mặt Cắt",
      play: "Chạy",
      pause: "Dừng",
      resetCam: "Đặt lại",
      fpsLabel: "TRỰC TIẾP",
      pickHint: "Nhấn blade GPU, tủ rack hoặc tuyến quang 3D",
      legendCopper: "NVLink5 1.8TB/s",
      legendCyan: "Trục IB-XDR",
      legendEmerald: "CDU & Dự Phòng",
      legendCrimson: "89C / XID-79",
      fallbackTitle: "Sơ Đồ Đo Lường SuperPOD NVL72",
      fallbackBody: "WebGL không khả dụng; hệ thống đo lường 72 blade vẫn hoạt động chính xác.",
    },
    livingWorld: {
      barLabel: "KỊCH BẢN 3D",
      phase1: "01 Huấn Luyện NVLink 5",
      phase2: "02 Đồng Bộ Gradient AllReduce",
      phase3: "03 Robot Thay Blade Dự Phòng",
      phase4: "04 Khóa Hiệu Suất 99.4%",
      autoCycleOn: "Tự Chuyển",
      autoCycleOff: "Thủ Công",
      tourBtn: "Tham Quan",
      tourActivePrefix: "Tham Quan",
      soundOff: "Âm Thanh: TẮT",
      soundOn: "Âm Thanh: BẬT",
      status1: "Robot thay blade & drone IR tuần tra NVL72 | CDU 24.5 C",
      status2: "Bus quang đồng-lam tăng tốc Ring AllReduce | Bơm CDU tăng áp",
      status3: "Robot thủy lực rút blade 89C R2-B11 -> Nạp dự phòng lạnh",
      status4: "Vòng hào quang khóa hiệu suất 99.4% | Phòng máy tự hành ổn định",
    },
    hierarchy: {
      title: "Cấu Trúc SuperPOD",
      subtitle: "4 Tủ NVL72 | 72 Blade",
      racksHeading: "Tủ Tính Toán NVL72",
      opticsHeading: "Tuyến Quang InfiniBand XDR",
      cdusHeading: "Bộ Phân Phối Làm Mát CDU",
      cduStatus: "2x CDU 120kW Hoạt Động | Cấp 24.5 C",
      activeFaults: "lỗi",
      cleanState: "ỔN ĐỊNH",
      hotSpareTag: "DỰ PHÒNG",
      clickBladeHint: "Chọn ô nhiệt bất kỳ để trượt blade ra ngoài trong 3D",
    },
    flamegraph: {
      title: "Biểu Đồ Lửa NCCL Collective Trực Tiếp & Tua Bước Huấn Luyện",
      subtitle: "Đồng bộ thời gian thực với gói tin quang 3D và nghẽn rào chắn",
      algoRing: "Ring AllReduce",
      algoTree: "Cây Nhị Phân Kép",
      algoNvls: "Phân Cấp NVLS",
      stepLabel: "Bước Huấn Luyện",
      seedLabel: "Hạt giống",
      lastCkpt: "Ckpt Gần Nhất",
      rollbackLoss: "Bước Quay Lui",
      barrierStall: "Nghẽn Rào Chắn",
      autoPlayStep: "Tua Tự Động",
      pauseStep: "Giữ Bước",
      phaseCompute: "Tính GEMM",
      phaseTp: "NVLink5 TP",
      phaseBubble: "Bong Bóng 1F1B",
      phaseDp: "Đồng Bộ DP",
      phaseStall: "Nghẽn Rào Chắn",
      phaseDrain: "Cô Lập Nóng",
    },
    inspector: {
      tabChaos: "Blade",
      tabCollectives: "NCCL",
      tabPolicy: "So Sánh",
      tabFinops: "FinOps",
      tabExport: "Xuất",
      expandWide: "Mở Rộng",
      compactDock: "Thu Gọn",
    },
    chaos: {
      title: "Kiểm Tra Phần Cứng 3D & Bộ Tiêm Lỗi Chaos",
      subtitle: "Tiêm sự cố trực tiếp lên blade NVL72 hoặc tuyến quang XDR vừa chọn",
      selectedBlade: "Blade GPU Đang Kiểm Tra",
      selectedLink: "Tuyến Quang Đang Kiểm Tra",
      junctionTemp: "Nhiệt Độ Lõi",
      coolantDelta: "Chênh Nhiệt Làm Mát",
      hbmUsage: "Dung Lượng HBM3e",
      nvlinkLanes: "Làn NVLink 5.0",
      bladePower: "Công Suất Blade",
      faultStatus: "Trạng Thái Phần Cứng",
      injectThermal: "Tiêm Quá Nhiệt 89 C",
      injectOptic: "Tiêm Nhấp Nháy Quang",
      injectXid79: "Tiêm Lỗi HBM XID-79",
      clearFault: "Xóa Lỗi Blade Này",
      resetAllFaults: "Xóa Toàn Bộ Lỗi",
      autoFailoverLabel: "Tự Động Cô Lập & Chuyển Dự Phòng",
      autoFailoverOn: "BẬT - CHUYỂN MẠCH DỰ PHÒNG",
      autoFailoverOff: "TẮT - NGHẼN RÀO CHẮN TĨNH",
      toggleLinkFlap: "Tiêm Nhấp Nháy Tuyến",
      clearLinkFlap: "Ổn Định Tuyến Quang",
      berLabel: "Tỷ Lệ Lỗi Bit (BER)",
      linkRateLabel: "Băng Thông Thực Tế",
      activeFaultRegistry: "Danh Sách Sự Cố Cụm",
      noActiveFaults: "Toàn bộ 72 blade và 4 tuyến quang đều ổn định",
      focusMacroBtn: "Phóng Cận Blade",
    },
    collectives: {
      title: "Phòng Thí Nghiệm NCCL Ring vs Tree vs NVLS",
      subtitle: "Bộ giải độ trễ phân cấp alpha-beta và giao điểm băng thông bus",
      gpuCount: "Quy Mô Cụm (GPU)",
      messageSize: "Gói Gradient (MB)",
      interconnect: "Mạng RDMA Liên Node",
      nvlinkDomain: "Miền NVLink Nội Node",
      railOptimized: "Fat-Tree Tối Ưu Rail",
      ecnCongestion: "Tỷ Lệ Nghẽn ECN / PFC",
      enabled: "Bật",
      disabled: "Tắt",
      ringCardTitle: "Ring AllReduce",
      treeCardTitle: "Cây Nhị Phân Kép",
      nvlsCardTitle: "Phân Cấp NVLS",
      recommendedBadge: "TỐI ƯU",
      totalLatency: "Độ Trễ Bước",
      busBandwidth: "BusBW",
      effectiveRail: "Rail RDMA Thực Tế",
      speedupDelta: "Lợi Thế Ring/Tree",
      chartTitle: "Độ Trễ Theo Quy Mô (8 -> 4,096 GPU)",
      ringSeries: "Ring",
      treeSeries: "DB-Tree",
      nvlsSeries: "NVLS+SHARP",
      sync3dAlgo: "Thuật Toán 3D Hiện Tại",
    },
    policy: {
      title: "Phòng Lab A/B: Tự Động Cô Lập vs Rào Chắn Tĩnh",
      subtitle: "Định lượng chênh lệch hiệu suất ETTR, MFU thực và giờ GPU tiết kiệm",
      staticTitle: "Chính Sách A: Rào Chắn Tĩnh",
      failoverTitle: "Chính Sách B: Tự Động Cô Lập",
      ettrGain: "Tăng Trưởng ETTR",
      mfuDelta: "Tăng MFU Thực Tế",
      savedGpuHrs: "Giờ GPU Tiết Kiệm / Ngày",
      savedUsdDay: "Ngân Sách Tiết Kiệm / Ngày",
      recoverySpeedup: "Tăng Tốc Phục Hồi",
      goodputEttr: "Hiệu Suất ETTR",
      tailAmplification: "Hệ Số Khuếch Đại Đuôi",
      recoveryTime: "Thời Gian Khôi Phục",
      stragglerSlowdown: "Mức Chậm Straggler (%)",
      opticalFlaps: "Nhấp Nháy Quang / Giờ",
      ckptInterval: "Chu Kỳ Checkpoint (Phút)",
      ckptMode: "Cơ Chế Checkpoint",
      ckptAsync: "Bất Đồng Bộ RAM (DRAM/NVMe)",
      ckptSync: "Đồng Bộ Chặn NFS / Lustre",
      youngDalyOpt: "Tối Ưu Young-Daly",
      curveTitle: "Đường Cong Young-Daly ETTR (Async vs Sync NFS)",
      asyncSeries: "Async In-Memory",
      syncSeries: "Sync NFS",
      applyFailoverBtn: "Bật Tự Động Cô Lập Trong 3D",
      applyStaticBtn: "Chuyển Về Rào Chắn Tĩnh",
    },
    finops: {
      title: "FinOps Huấn Luyện AI & Bộ Giải Song Song 4D",
      subtitle: "Đường biên Pareto chi phí ($/1M token) cho mô hình 70B / 405B / 1T MoE",
      presetLabel: "Cấu Hình Mô Hình Nền Tảng",
      modelSize: "Tham Số Mô Hình (Tỷ)",
      tpLabel: "TP",
      ppLabel: "PP",
      dpLabel: "DP",
      cpLabel: "CP (Ring-Attn)",
      microBatches: "Số Micro-Batch",
      seqLength: "Độ Dài Ngữ Cảnh",
      targetTokens: "Tổng Token Huấn Luyện (Nghìn Tỷ)",
      gpuRate: "Đơn Giá GPU ($/giờ)",
      fp8Toggle: "Bộ Tính Toán FP8",
      overlapToggle: "Chồng Lấp Giao Tiếp",
      costPerMillion: "Chi Phí / 1M Token",
      stragglerWasteDay: "Lãng Phí Straggler / Ngày",
      clusterHourly: "Chi Phí Cụm / Giờ",
      totalRunCost: "Tổng Ngân Sách Chạy",
      vramFootprint: "HBM3e / GPU",
      powerDraw: "Công Suất Điện (PUE 1.12)",
      frontierTitle: "Đường Biên Pareto Chi Phí vs Lưu Lượng ($/1M Tok)",
      paretoTag: "TỐI ƯU PARETO",
      diagnoses: {
        TP_SPILLS_OVER_RDMA: "NGHIÊM TRỌNG: TP tràn miền NVLink ra mạng RDMA",
        HBM_CAPACITY_EXCEEDED: "NGHIÊM TRỌNG: Dung lượng phân mảnh vượt mức HBM GPU",
        PIPELINE_BUBBLE_BOUND: "CẢNH BÁO: Bong bóng pipeline >14% - cần tăng micro-batch",
        DP_ALLREDUCE_BOUND: "LƯU Ý: Đồng bộ DP chiếm tỷ trọng cao - bật chồng lấp",
        COMPUTE_OPTIMAL_BALANCED: "TỐI ƯU: Phân mảnh 4D cân bằng trong miền NVLink",
      },
    },
    exportPanel: {
      title: "Xuất Cấu Hình Production & Báo Cáo A4",
      subtitle: "Sinh tập tin Slurm sbatch, NCCL env, VolcanoJob YAML & hồ sơ kiểm toán",
      clusterNameLabel: "Mã Định Danh Cụm Đã Lọc",
      sanitizedNote: "Áp dụng bộ lọc ASCII [A-Za-z0-9_-] chống tiêm lệnh.",
      fileEnv: "nccl.env",
      fileSlurm: "slurm.sbatch",
      fileVolcano: "volcano.yaml",
      fileManifest: "manifest.json",
      copyBtn: "Sao Chép",
      copiedBtn: "Đã Chép",
      downloadBtn: "Tải File",
      csvBtn: "CSV (UTF-8 BOM)",
      auditBtn: "Báo Cáo A4",
      auditModalTitle: "BÁO CÁO KIỂM TOÁN KIẾN TRÚC & FINOPS NEXUS SUPERPOD A4",
      printPdfBtn: "In / Lưu PDF",
      closeBtn: "Đóng",
    },
  },
};
