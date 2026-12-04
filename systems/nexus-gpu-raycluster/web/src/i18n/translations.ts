export type Lang = "en" | "vi";

export interface TranslationCatalog {
  brandTitle: string;
  brandSubtitle: string;
  versionTag: string;
  tabs: {
    superpod: string;
    allreduce: string;
    parallelism: string;
    export: string;
  };
  header: {
    langToggle: string;
    shortcutsBtn: string;
    liveStatus: string;
    stragglerAlert: string;
    failoverProtected: string;
  };
  shortcuts: {
    title: string;
    close: string;
    tabsDesc: string;
    spaceDesc: string;
    resetDesc: string;
    langDesc: string;
    legendDesc: string;
    escDesc: string;
  };
  viewport: {
    sceneTitle: string;
    sceneSubtitle: string;
    camSuperpod: string;
    camNvswitch: string;
    camRingFlow: string;
    play: string;
    pause: string;
    resetCam: string;
    autoFailoverLabel: string;
    autoFailoverOn: string;
    autoFailoverOff: string;
    collectiveMode: string;
    modeAuto: string;
    modeRing: string;
    modeTree: string;
    interconnectLabel: string;
    stragglerSeverityLabel: string;
    rackLegendCopper: string;
    rackLegendCyan: string;
    rackLegendEmerald: string;
    rackLegendMagenta: string;
    kpiBusBw: string;
    kpiStepLatency: string;
    kpiGoodputEttr: string;
    kpiMfu: string;
    bladeStatusActive: string;
    bladeStatusDrained: string;
    bladeStatusThrottled: string;
    fallbackTitle: string;
    fallbackBody: string;
    fpsLabel: string;
  };
  allreduce: {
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
    recommendedBadge: string;
    totalLatency: string;
    latencyTerm: string;
    bandwidthTerm: string;
    busBandwidth: string;
    algoBandwidth: string;
    nvlinkIntra: string;
    effectiveRail: string;
    speedupDelta: string;
    chartTitle: string;
    chartSubtitle: string;
    chartYAxis: string;
    chartXAxis: string;
    ringSeries: string;
    treeSeries: string;
    tableGpu: string;
    tableRingLat: string;
    tableTreeLat: string;
    tableRingBw: string;
    tableTreeBw: string;
    tableWinner: string;
    algoRing: string;
    algoTree: string;
  };
  parallelism: {
    title: string;
    subtitle: string;
    modelSize: string;
    tpLabel: string;
    ppLabel: string;
    dpLabel: string;
    microBatches: string;
    seqLength: string;
    globalBatch: string;
    fp8Toggle: string;
    overlapToggle: string;
    mfuKpi: string;
    throughputKpi: string;
    stepTimeKpi: string;
    vramKpi: string;
    breakdownTitle: string;
    segCompute: string;
    segPpBubble: string;
    segTpComm: string;
    segPpP2p: string;
    segDpComm: string;
    diagnosisLabel: string;
    diagnoses: {
      TP_SPILLS_OVER_RDMA: string;
      HBM_CAPACITY_EXCEEDED: string;
      PIPELINE_BUBBLE_BOUND: string;
      DP_ALLREDUCE_BOUND: string;
      COMPUTE_OPTIMAL_BALANCED: string;
    };
    ettrTitle: string;
    ettrSubtitle: string;
    stragglerSlowdown: string;
    opticalFlaps: string;
    gpuMtbf: string;
    ckptInterval: string;
    ckptMode: string;
    ckptAsync: string;
    ckptSync: string;
    autoFailover: string;
    goodputEttr: string;
    tailAmplification: string;
    clusterMtbf: string;
    youngDalyOpt: string;
    failoverGain: string;
    healthTier: string;
    tiers: {
      OPTIMAL: string;
      DEGRADED_WATCH: string;
      CRITICAL_STRAGGLER: string;
    };
    ettrChartTitle: string;
    ettrChartSubtitle: string;
    ettrAsyncSeries: string;
    ettrSyncSeries: string;
    ettrXAxis: string;
    ettrYAxis: string;
  };
  exportTab: {
    title: string;
    subtitle: string;
    clusterNameLabel: string;
    sanitizedNote: string;
    summaryNodes: string;
    summaryAlgo: string;
    summaryDomain: string;
    summaryCheckpoint: string;
    fileEnv: string;
    fileSlurm: string;
    fileManifest: string;
    copyBtn: string;
    copiedBtn: string;
    downloadBtn: string;
  };
  footer: {
    left: string;
    right: string;
  };
}

export const TRANSLATIONS: Record<Lang, TranslationCatalog> = {
  en: {
    brandTitle: "NEXUS GPU RAYCLUSTER",
    brandSubtitle: "3D Multi-Node AI Training Fabric, NVL72 SuperPOD & ETTR Goodput Twin",
    versionTag: "v3.0 CRYO-COPPER",
    tabs: {
      superpod: "01 3D SuperPOD Fabric",
      allreduce: "02 Ring vs Tree AllReduce",
      parallelism: "03 3D Parallelism & ETTR",
      export: "04 NCCL & Slurm Export",
    },
    header: {
      langToggle: "VI",
      shortcutsBtn: "Shortcuts (?)",
      liveStatus: "FABRIC TELEMETRY ACTIVE",
      stragglerAlert: "STRAGGLER BARRIER STALL",
      failoverProtected: "HOT-SPARE REROUTE ARMED",
    },
    shortcuts: {
      title: "VIP Studio Keyboard Shortcuts",
      close: "Close (Esc)",
      tabsDesc: "Switch active engineering workspace tab",
      spaceDesc: "Pause / resume 3D gradient packet flow",
      resetDesc: "Smooth reset to SUPERPOD overview camera",
      langDesc: "Toggle English / Vietnamese interface",
      legendDesc: "Toggle this keyboard shortcuts legend",
      escDesc: "Dismiss open overlays",
    },
    viewport: {
      sceneTitle: "NVL72 Liquid-Cooled SuperPOD Optical Fabric",
      sceneSubtitle: "NVLink 5.0 Copper Backplanes, InfiniBand Spine Collectives & Straggler Auto-Drain",
      camSuperpod: "SUPERPOD",
      camNvswitch: "NVSWITCH",
      camRingFlow: "RING-FLOW",
      play: "Play",
      pause: "Pause",
      resetCam: "Reset",
      autoFailoverLabel: "Auto-Failover Drain",
      autoFailoverOn: "ARMED - HOT-SPARE REROUTED",
      autoFailoverOff: "OFF - STRAGGLER STALLING",
      collectiveMode: "Optical Collective",
      modeAuto: "Auto Optimal",
      modeRing: "Ring AllReduce",
      modeTree: "Double-Binary Tree",
      interconnectLabel: "Inter-Node RDMA Fabric",
      stragglerSeverityLabel: "Thermal Straggler Slowdown",
      rackLegendCopper: "NVLink 5.0 Copper Backplane (1.8 TB/s)",
      rackLegendCyan: "InfiniBand / RoCEv2 Optical Spine",
      rackLegendEmerald: "Liquid Cooling Manifold & Hot-Spare",
      rackLegendMagenta: "Thermal Straggler Blade (Node-2)",
      kpiBusBw: "Effective BusBW",
      kpiStepLatency: "AllReduce Latency",
      kpiGoodputEttr: "Goodput ETTR",
      kpiMfu: "Cluster MFU",
      bladeStatusActive: "NOMINAL 42 C",
      bladeStatusDrained: "DRAINED -> HOT-SPARE ONLINE",
      bladeStatusThrottled: "THERMAL THROTTLE 89 C",
      fallbackTitle: "NVL72 SuperPOD Vector Telemetry Fallback",
      fallbackBody: "Hardware WebGL context unavailable; displaying deterministic topology schematic.",
      fpsLabel: "LIVE",
    },
    allreduce: {
      title: "Ring-AllReduce vs Double-Binary-Tree Collective Engine",
      subtitle: "Hierarchical NVLink + RDMA alpha-beta latency and bus-bandwidth crossover simulator",
      gpuCount: "Cluster GPU Scale",
      messageSize: "Gradient Bucket Size (MB)",
      interconnect: "Inter-Node RDMA Fabric",
      nvlinkDomain: "Intra-Node NVLink Domain",
      railOptimized: "Rail-Optimized Fat-Tree",
      ecnCongestion: "ECN / PFC Congestion Ratio",
      enabled: "Enabled",
      disabled: "Disabled",
      ringCardTitle: "Ring-AllReduce (O(N) Latency)",
      treeCardTitle: "Double-Binary-Tree (O(log N) Latency)",
      recommendedBadge: "OPTIMAL",
      totalLatency: "Total Collective Latency",
      latencyTerm: "Startup Latency (alpha)",
      bandwidthTerm: "Transfer Term (beta * M)",
      busBandwidth: "Bus Bandwidth (BusBW)",
      algoBandwidth: "Algorithm Bandwidth",
      nvlinkIntra: "NVLink Bi-Dir Domain",
      effectiveRail: "Effective RDMA Rail",
      speedupDelta: "Winner Latency Gain",
      chartTitle: "AllReduce Step Latency vs Cluster Scale (8 -> 4,096 GPUs)",
      chartSubtitle: "Log-scale crossover where Double-Binary-Tree overtakes Ring at large rank counts",
      chartYAxis: "Step Latency (ms)",
      chartXAxis: "Cluster Size (GPUs)",
      ringSeries: "Ring-AllReduce",
      treeSeries: "Double-Binary-Tree",
      tableGpu: "GPUs",
      tableRingLat: "Ring (ms)",
      tableTreeLat: "Tree (ms)",
      tableRingBw: "Ring BusBW",
      tableTreeBw: "Tree BusBW",
      tableWinner: "Winner",
      algoRing: "RING",
      algoTree: "TREE",
    },
    parallelism: {
      title: "3D Parallelism (TP x PP x DP) & MFU Overlap Analyzer",
      subtitle: "Quantify NVLink domain spill, 1F1B pipeline bubbles, ZeRO-1 HBM usage, and step compute efficiency",
      modelSize: "Model Parameters (B)",
      tpLabel: "Tensor Parallel (TP)",
      ppLabel: "Pipeline Parallel (PP)",
      dpLabel: "Data Parallel (DP)",
      microBatches: "Micro-Batches (M)",
      seqLength: "Sequence Length",
      globalBatch: "Global Batch (M Tokens)",
      fp8Toggle: "FP8 Tensor Engine",
      overlapToggle: "Async Comm Overlap",
      mfuKpi: "Model FLOPs Utilization",
      throughputKpi: "Cluster Throughput",
      stepTimeKpi: "Total Step Time",
      vramKpi: "HBM Footprint / GPU",
      breakdownTitle: "Step Execution Time Decomposition",
      segCompute: "Kernel Compute",
      segPpBubble: "PP 1F1B Bubble",
      segTpComm: "TP AllReduce",
      segPpP2p: "PP P2P Send/Recv",
      segDpComm: "DP Gradient Sync",
      diagnosisLabel: "Architecture Diagnosis",
      diagnoses: {
        TP_SPILLS_OVER_RDMA: "CRITICAL: Tensor Parallel exceeds NVLink domain and spills onto RDMA rails",
        HBM_CAPACITY_EXCEEDED: "CRITICAL: Sharded weights + optimizer + activations exceed GPU HBM capacity",
        PIPELINE_BUBBLE_BOUND: "WARNING: Pipeline bubble >14% - increase micro-batches or lower PP stages",
        DP_ALLREDUCE_BOUND: "NOTICE: Data-parallel AllReduce dominates comm - enable overlap or faster fabric",
        COMPUTE_OPTIMAL_BALANCED: "OPTIMAL: Balanced 3D sharding inside NVLink domain with high compute overlap",
      },
      ettrTitle: "Straggler Tail Amplification & Young-Daly ETTR Goodput",
      ettrSubtitle: "Compare non-blocking async in-memory checkpointing against synchronous NFS storage restarts",
      stragglerSlowdown: "Thermal Straggler Slowdown (%)",
      opticalFlaps: "Optical Transceiver Flaps / Hr",
      gpuMtbf: "Single-GPU Hardware MTBF (Hrs)",
      ckptInterval: "Checkpoint Interval (Min)",
      ckptMode: "Checkpoint Backend",
      ckptAsync: "Async In-Memory (DRAM/NVMe)",
      ckptSync: "Sync Blocking NFS / Lustre",
      autoFailover: "Hot-Spare Auto-Drain Failover",
      goodputEttr: "Effective Goodput ETTR",
      tailAmplification: "Barrier Tail Amplification",
      clusterMtbf: "Cluster Mean Time Between Failures",
      youngDalyOpt: "Young-Daly Optimal Interval",
      failoverGain: "ETTR Saved by Auto-Failover",
      healthTier: "Cluster Resilience Tier",
      tiers: {
        OPTIMAL: "OPTIMAL RESILIENCE",
        DEGRADED_WATCH: "DEGRADED WATCH",
        CRITICAL_STRAGGLER: "CRITICAL STRAGGLER STALL",
      },
      ettrChartTitle: "ETTR Goodput vs Checkpoint Interval (Async In-Memory vs Sync NFS)",
      ettrChartSubtitle: "Young-Daly efficiency curve balancing rollback waste against checkpoint write stall",
      ettrAsyncSeries: "Async In-Memory ETTR (%)",
      ettrSyncSeries: "Sync NFS Restart ETTR (%)",
      ettrXAxis: "Checkpoint Cadence (Minutes)",
      ettrYAxis: "Goodput ETTR (%)",
    },
    exportTab: {
      title: "Production NCCL 2.21+ & Slurm sbatch Manifest Exporter",
      subtitle: "Deterministic, shell-sanitized launch artifacts synchronized to active fabric and ETTR parameters",
      clusterNameLabel: "Sanitized Cluster Identifier",
      sanitizedNote: "Strict ASCII [A-Za-z0-9_-] sanitization enforced against command injection.",
      summaryNodes: "Scheduled Nodes",
      summaryAlgo: "Recommended NCCL_ALGO",
      summaryDomain: "NVLink Domain",
      summaryCheckpoint: "Checkpoint Backend",
      fileEnv: "nccl.env",
      fileSlurm: "slurm_superpod.sbatch",
      fileManifest: "fabric_manifest.json",
      copyBtn: "Copy Artifact",
      copiedBtn: "Copied",
      downloadBtn: "Download File",
    },
    footer: {
      left: "Nexus GPU RayCluster v3.0 — .NET 10 + React 19 + Three.js 60 FPS Digital Twin",
      right: "Datacenter Cryo-Copper Telemetry | Press ? for shortcuts",
    },
  },
  vi: {
    brandTitle: "NEXUS GPU RAYCLUSTER",
    brandSubtitle: "Bản Sao Số Mạng Huấn Luyện AI Đa Node 3D, NVL72 SuperPOD & Hiệu Suất ETTR",
    versionTag: "v3.0 CRYO-COPPER",
    tabs: {
      superpod: "01 Tủ Rack 3D SuperPOD",
      allreduce: "02 Ring vs Tree AllReduce",
      parallelism: "03 Song Song 3D & ETTR",
      export: "04 Xuất NCCL & Slurm",
    },
    header: {
      langToggle: "EN",
      shortcutsBtn: "Phím tắt (?)",
      liveStatus: "ĐO LƯỜNG MẠNG TRỰC TIẾP",
      stragglerAlert: "NGHẼN RÀO CHẮN STRAGGLER",
      failoverProtected: "DỰ PHÒNG NÓNG SẴN SÀNG",
    },
    shortcuts: {
      title: "Phím Tắt Studio VIP Pro",
      close: "Đóng (Esc)",
      tabsDesc: "Chuyển đổi giữa 4 không gian kỹ thuật",
      spaceDesc: "Tạm dừng / tiếp tục luồng gói tin gradient 3D",
      resetDesc: "Đưa góc quay về tổng quan SUPERPOD mượt mà",
      langDesc: "Chuyển đổi ngôn ngữ Tiếng Anh / Tiếng Việt",
      legendDesc: "Bật / tắt bảng hướng dẫn phím tắt",
      escDesc: "Đóng các hộp thoại đang mở",
    },
    viewport: {
      sceneTitle: "Mạng Quang SuperPOD NVL72 Làm Mát Chất Lỏng",
      sceneSubtitle: "Bảng Mạch Đồng NVLink 5.0, Trục Quang InfiniBand & Tự Động Cô Lập Blade Chậm",
      camSuperpod: "SUPERPOD",
      camNvswitch: "NVSWITCH",
      camRingFlow: "LUỒNG RING",
      play: "Chạy",
      pause: "Tạm dừng",
      resetCam: "Đặt lại",
      autoFailoverLabel: "Tự Động Chuyển Mạch Lỗi",
      autoFailoverOn: "BẬT - ĐÃ CHUYỂN SANG DỰ PHÒNG",
      autoFailoverOff: "TẮT - STRAGGLER GÂY NGHẼN",
      collectiveMode: "Thuật Toán Đồng Bộ Quang",
      modeAuto: "Tự Động Tối Ưu",
      modeRing: "Ring AllReduce",
      modeTree: "Cây Nhị Phân Kép",
      interconnectLabel: "Mạng RDMA Liên Node",
      stragglerSeverityLabel: "Mức Độ Chậm Nhiệt Straggler",
      rackLegendCopper: "Bảng Mạch Đồng NVLink 5.0 (1.8 TB/s)",
      rackLegendCyan: "Trục Quang InfiniBand / RoCEv2",
      rackLegendEmerald: "Ống Làm Mát Chất Lỏng & Dự Phòng Nóng",
      rackLegendMagenta: "Blade Quá Nhiệt Straggler (Node-2)",
      kpiBusBw: "Băng Thông BusBW",
      kpiStepLatency: "Độ Trễ AllReduce",
      kpiGoodputEttr: "Hiệu Suất ETTR",
      kpiMfu: "Chỉ Số MFU Cụm",
      bladeStatusActive: "ỔN ĐỊNH 42 C",
      bladeStatusDrained: "ĐÃ CÔ LẬP -> DỰ PHÒNG HOẠT ĐỘNG",
      bladeStatusThrottled: "QUÁ NHIỆT GIẢM XUNG 89 C",
      fallbackTitle: "Sơ Đồ Vector Dự Phòng SuperPOD NVL72",
      fallbackBody: "WebGL không khả dụng; hiển thị sơ đồ kiến trúc mạng xác định.",
      fpsLabel: "TRỰC TIẾP",
    },
    allreduce: {
      title: "Bộ Mô Phỏng Tập Thể Ring-AllReduce vs Cây Nhị Phân Kép",
      subtitle: "Phân tích độ trễ alpha-beta phân cấp NVLink + RDMA và điểm giao cắt băng thông bus",
      gpuCount: "Quy Mô GPU Cụm",
      messageSize: "Kích Thước Gói Gradient (MB)",
      interconnect: "Mạng RDMA Liên Node",
      nvlinkDomain: "Miền NVLink Nội Node",
      railOptimized: "Fat-Tree Tối Ưu Theo Rail",
      ecnCongestion: "Tỷ Lệ Nghẽn ECN / PFC",
      enabled: "Bật",
      disabled: "Tắt",
      ringCardTitle: "Ring-AllReduce (Độ Trễ O(N))",
      treeCardTitle: "Cây Nhị Phân Kép (Độ Trễ O(log N))",
      recommendedBadge: "TỐI ƯU",
      totalLatency: "Tổng Độ Trễ Tập Thể",
      latencyTerm: "Độ Trễ Khởi Tạo (alpha)",
      bandwidthTerm: "Thời Gian Truyền (beta * M)",
      busBandwidth: "Băng Thông Bus (BusBW)",
      algoBandwidth: "Băng Thông Thuật Toán",
      nvlinkIntra: "Miền NVLink Hai Chiều",
      effectiveRail: "Rail RDMA Thực Tế",
      speedupDelta: "Mức Cải Thiện Độ Trễ",
      chartTitle: "Độ Trễ Bước AllReduce Theo Quy Mô Cụm (8 -> 4,096 GPU)",
      chartSubtitle: "Điểm giao cắt logarit nơi Cây Nhị Phân Kép vượt trội Ring ở cụm lớn",
      chartYAxis: "Độ Trễ Bước (ms)",
      chartXAxis: "Quy Mô Cụm (GPU)",
      ringSeries: "Ring-AllReduce",
      treeSeries: "Cây Nhị Phân Kép",
      tableGpu: "Số GPU",
      tableRingLat: "Ring (ms)",
      tableTreeLat: "Tree (ms)",
      tableRingBw: "Ring BusBW",
      tableTreeBw: "Tree BusBW",
      tableWinner: "Tối Ưu",
      algoRing: "RING",
      algoTree: "TREE",
    },
    parallelism: {
      title: "Phân Tích Song Song 3D (TP x PP x DP) & Chồng Lấp MFU",
      subtitle: "Đánh giá tràn miền NVLink, bong bóng pipeline 1F1B, bộ nhớ HBM ZeRO-1 và hiệu suất tính toán",
      modelSize: "Tham Số Mô Hình (Tỷ)",
      tpLabel: "Song Song Tensor (TP)",
      ppLabel: "Song Song Pipeline (PP)",
      dpLabel: "Song Song Dữ Liệu (DP)",
      microBatches: "Số Micro-Batch (M)",
      seqLength: "Độ Dài Chuỗi Token",
      globalBatch: "Lô Toàn Cục (Triệu Token)",
      fp8Toggle: "Bộ Tính Toán FP8",
      overlapToggle: "Chồng Lấp Giao Tiếp Bất Đồng Bộ",
      mfuKpi: "Hiệu Suất FLOPs (MFU)",
      throughputKpi: "Lưu Lượng Cụm",
      stepTimeKpi: "Tổng Thời Gian Bước",
      vramKpi: "Bộ Nhớ HBM / GPU",
      breakdownTitle: "Phân Rã Thời Gian Thực Thi Một Bước",
      segCompute: "Tính Toán Kernel",
      segPpBubble: "Bong Bóng PP 1F1B",
      segTpComm: "TP AllReduce",
      segPpP2p: "Truyền PP P2P",
      segDpComm: "Đồng Bộ Gradient DP",
      diagnosisLabel: "Chẩn Đoán Kiến Trúc",
      diagnoses: {
        TP_SPILLS_OVER_RDMA: "NGHIÊM TRỌNG: TP vượt miền NVLink và tràn ra mạng RDMA liên node",
        HBM_CAPACITY_EXCEEDED: "NGHIÊM TRỌNG: Trọng số + optimizer + activation vượt dung lượng HBM",
        PIPELINE_BUBBLE_BOUND: "CẢNH BÁO: Bong bóng pipeline >14% - tăng micro-batch hoặc giảm tầng PP",
        DP_ALLREDUCE_BOUND: "LƯU Ý: Đồng bộ DP AllReduce chiếm tỷ trọng lớn - bật chồng lấp giao tiếp",
        COMPUTE_OPTIMAL_BALANCED: "TỐI ƯU: Phân mảnh 3D cân bằng trong miền NVLink với hiệu suất cao",
      },
      ettrTitle: "Khuếch Đại Độ Trễ Straggler & Hiệu Suất ETTR Young-Daly",
      ettrSubtitle: "So sánh checkpoint bất đồng bộ trên RAM với khởi động lại NFS đồng bộ",
      stragglerSlowdown: "Mức Chậm Straggler Nhiệt (%)",
      opticalFlaps: "Số Lần Nhấp Nháy Quang / Giờ",
      gpuMtbf: "MTBF Phần Cứng Mỗi GPU (Giờ)",
      ckptInterval: "Chu Kỳ Checkpoint (Phút)",
      ckptMode: "Cơ Chế Lưu Checkpoint",
      ckptAsync: "Bất Đồng Bộ Trong RAM (DRAM/NVMe)",
      ckptSync: "Đồng Bộ Chặn Trên NFS / Lustre",
      autoFailover: "Tự Động Cô Lập & Thay Dự Phòng Nóng",
      goodputEttr: "Hiệu Suất Thực ETTR",
      tailAmplification: "Hệ Số Khuếch Đại Đuôi",
      clusterMtbf: "MTBF Toàn Cụm GPU",
      youngDalyOpt: "Chu Kỳ Tối Ưu Young-Daly",
      failoverGain: "ETTR Tăng Nhờ Auto-Failover",
      healthTier: "Cấp Độ Bền Vững Cụm",
      tiers: {
        OPTIMAL: "BỀN VỮNG TỐI ƯU",
        DEGRADED_WATCH: "CẦN THEO DÕI SUY GIẢM",
        CRITICAL_STRAGGLER: "NGHẼN STRAGGLER NGHIÊM TRỌNG",
      },
      ettrChartTitle: "ETTR Goodput Theo Chu Kỳ Checkpoint (Async In-Memory vs Sync NFS)",
      ettrChartSubtitle: "Đường cong Young-Daly cân bằng tổn thất quay lui với chi phí ghi checkpoint",
      ettrAsyncSeries: "ETTR Async In-Memory (%)",
      ettrSyncSeries: "ETTR Sync NFS (%)",
      ettrXAxis: "Chu Kỳ Checkpoint (Phút)",
      ettrYAxis: "Hiệu Suất ETTR (%)",
    },
    exportTab: {
      title: "Bộ Xuất Cấu Hình NCCL 2.21+ & Slurm sbatch Chuẩn Production",
      subtitle: "Tự động sinh tập tin triển khai đã lọc an toàn shell đồng bộ với thông số mạng hiện tại",
      clusterNameLabel: "Tên Định Danh Cụm Đã Lọc",
      sanitizedNote: "Áp dụng bộ lọc ký tự ASCII [A-Za-z0-9_-] chống tiêm lệnh shell.",
      summaryNodes: "Số Node Cấp Phát",
      summaryAlgo: "NCCL_ALGO Khuyến Nghị",
      summaryDomain: "Miền NVLink",
      summaryCheckpoint: "Cơ Chế Checkpoint",
      fileEnv: "nccl.env",
      fileSlurm: "slurm_superpod.sbatch",
      fileManifest: "fabric_manifest.json",
      copyBtn: "Sao Chép",
      copiedBtn: "Đã Chép",
      downloadBtn: "Tải Tập Tin",
    },
    footer: {
      left: "Nexus GPU RayCluster v3.0 — Bản Sao Số .NET 10 + React 19 + Three.js 60 FPS",
      right: "Giao Diện Cryo-Copper | Nhấn ? để xem phím tắt",
    },
  },
};
