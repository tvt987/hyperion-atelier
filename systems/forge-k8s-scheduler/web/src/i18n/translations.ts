export type Locale = "en" | "vi";

export interface Translations {
  brandTitle: string;
  brandSubtitle: string;
  milestoneBadge: string;
  tabs: {
    rack3d: string;
    binPacking: string;
    gangKarpenter: string;
    yamlExport: string;
  };
  scenarios: Record<string, { label: string; desc: string }>;
  controls: {
    scenarioLabel: string;
    clusterModeLabel: string;
    modeFragmented: string;
    modeConsolidated: string;
    spotRightSizing: string;
    nvLinkStrict: string;
    migPacking: string;
    gangAtomic: string;
    scoringPlugin: string;
    mostAllocated: string;
    leastAllocated: string;
    cameraPresets: string;
    camCluster: string;
    camNvLink: string;
    camTopDown: string;
    autoOrbit: string;
    btnPause: string;
    btnPlay: string;
    btnResetCam: string;
  };
  shortcuts: {
    buttonLabel: string;
    title: string;
    tabs: string;
    playPause: string;
    resetCam: string;
    toggleLang: string;
    toggleHelp: string;
    closeHint: string;
  };
  kpis: {
    activeNodes: string;
    poweredDown: string;
    gpuPackingUtil: string;
    hourlyFinOps: string;
    monthlySavings: string;
    fragmentation: string;
    nvLinkLocality: string;
    spotNodes: string;
    scheduledPods: string;
  };
  scene: {
    title: string;
    subtitle: string;
    legendTraining: string;
    legendNvLink: string;
    legendMig: string;
    legendIdle: string;
    legendPoweredDown: string;
    legendFragmented: string;
    inspectorTitle: string;
    inspectorHint: string;
    nodeStatusActive: string;
    nodeStatusOff: string;
    slotsTitle: string;
    fallbackTitle: string;
  };
  charts: {
    utilTitle: string;
    utilSubtitle: string;
    gpuSeries: string;
    ramSeries: string;
    finOpsTitle: string;
    finOpsSubtitle: string;
    beforeLabel: string;
    afterLabel: string;
    savingsBadge: string;
    annualRunRate: string;
    poweredDownTag: string;
  };
  binPackTab: {
    title: string;
    subtitle: string;
    pluginWeightsTitle: string;
    migComparisonTitle: string;
    migPackedSummary: string;
    migUnpackedSummary: string;
    decisionsTableTitle: string;
    colPod: string;
    colGroup: string;
    colGpuMig: string;
    colNode: string;
    colNvLink: string;
    colScore: string;
    colStatus: string;
    statusBound: string;
    statusPending: string;
    filterRejectionsTitle: string;
  };
  gangTab: {
    title: string;
    subtitle: string;
    clusterSizeLabel: string;
    allowPreemptionLabel: string;
    naiveHeader: string;
    atomicHeader: string;
    admittedGangs: string;
    deadlockedGangs: string;
    wastedGpus: string;
    goodputPct: string;
    preemptedPods: string;
    jobMatrixTitle: string;
    timelineTitle: string;
    karpenterLogTitle: string;
    colAction: string;
    colTarget: string;
    colMove: string;
    colReason: string;
    colSavings: string;
  };
  yamlTab: {
    title: string;
    subtitle: string;
    namespaceLabel: string;
    podGroupLabel: string;
    minMemberLabel: string;
    gpusPerPodLabel: string;
    gpuArchLabel: string;
    migProfileLabel: string;
    consolidateAfterLabel: string;
    enableSpotLabel: string;
    copyBtn: string;
    copiedBtn: string;
    downloadBtn: string;
    docsIncludedTitle: string;
  };
  footer: {
    engineNote: string;
    stackNote: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    brandTitle: "FORGE K8S SCHEDULER",
    brandSubtitle: "3D GPU Cluster Bin-Packing, NVLink Gang Scheduling & Karpenter Consolidator",
    milestoneBadge: "v3.0 CONTROL PLANE",
    tabs: {
      rack3d: "01 3D GPU Cluster Rack",
      binPacking: "02 Bin-Packing & MIG",
      gangKarpenter: "03 Gang Scheduling & Karpenter",
      yamlExport: "04 K8s YAML Export",
    },
    scenarios: {
      "llm-training-mig-mix": {
        label: "LLM Pre-Training + MIG Inference",
        desc: "Llama-3 70B FSDP 16-GPU NVLink gang + DeepSeek B200 FP4 + 6x MIG 1g.10gb & 2x MIG 3g.40gb",
      },
      "multi-tenant-deadlock": {
        label: "Multi-Tenant Deadlock Stress",
        desc: "Competing Mixtral 16-GPU + Code-LLM 8-GPU gangs + B200 MoE + multi-tenant MIG slices",
      },
      "b200-nvlink5-burst": {
        label: "B200 NVLink-5 Spine Burst",
        desc: "Blackwell 405B FP4 1800 GB/s NVLink-5 trays + H100 LoRA serving + Audio Whisper MIG",
      },
      "spot-finops-consolidate": {
        label: "Spot FinOps Consolidation",
        desc: "Checkpointed synthetic-data batch + MMLU evals + OCR MIG packed onto Spot p5.48xlarge nodes",
      },
    },
    controls: {
      scenarioLabel: "Workload Scenario",
      clusterModeLabel: "Scheduler Mode",
      modeFragmented: "Naive LeastAllocated (Fragmented)",
      modeConsolidated: "MostAllocated + Gang + Karpenter",
      spotRightSizing: "Karpenter Spot Right-Sizing",
      nvLinkStrict: "NVLink Domain Affinity",
      migPacking: "MIG Slice Bin-Packing",
      gangAtomic: "Kueue/Volcano Atomic Gang",
      scoringPlugin: "NodeResourcesFit Strategy",
      mostAllocated: "MostAllocated (Bin-Pack)",
      leastAllocated: "LeastAllocated (Spread)",
      cameraPresets: "Camera View",
      camCluster: "CLUSTER",
      camNvLink: "NVLINK RACK",
      camTopDown: "TOP-DOWN",
      autoOrbit: "Auto Orbit",
      btnPause: "Pause",
      btnPlay: "Play",
      btnResetCam: "Reset Cam",
    },
    shortcuts: {
      buttonLabel: "Shortcuts",
      title: "Studio Keyboard Shortcuts",
      tabs: "Switch scheduler tabs",
      playPause: "Play / Pause cluster animation",
      resetCam: "Reset 3D rack camera",
      toggleLang: "Toggle EN / VI language",
      toggleHelp: "Toggle shortcut legend",
      closeHint: "Press Esc to close",
    },
    kpis: {
      activeNodes: "Active GPU Nodes",
      poweredDown: "Powered Down",
      gpuPackingUtil: "Active GPU Packing",
      hourlyFinOps: "Hourly Cloud Burn",
      monthlySavings: "Monthly FinOps Saved",
      fragmentation: "Fragmentation Index",
      nvLinkLocality: "NVLink Gang Locality",
      spotNodes: "Spot Right-Sized",
      scheduledPods: "Scheduled Pods",
    },
    scene: {
      title: "3D Multi-Rack H100 / B200 NVLink Cluster Topology",
      subtitle: "Click any 8-GPU NVSwitch server tray to inspect physical slots, MIG slices, and Karpenter power state.",
      legendTraining: "FSDP / Gang Pod",
      legendNvLink: "NVLink Fabric",
      legendMig: "MIG 1g/3g Slice",
      legendIdle: "Free GPU Socket",
      legendPoweredDown: "Karpenter Powered Off",
      legendFragmented: "Fragmented Stranding",
      inspectorTitle: "Selected Node Telemetry",
      inspectorHint: "Select a rack node below or click in 3D",
      nodeStatusActive: "ONLINE",
      nodeStatusOff: "POWERED DOWN",
      slotsTitle: "8-GPU NVSwitch Socket Matrix",
      fallbackTitle: "2D Rack Topology Fallback (WebGL Unavailable)",
    },
    charts: {
      utilTitle: "Cluster GPU & RAM Packing Utilization (%)",
      utilSubtitle: "Per-node compute density across active H100 SXM5 and B200 SXM6 trays",
      gpuSeries: "GPU Utilization %",
      ramSeries: "Host RAM %",
      finOpsTitle: "Hourly Cloud FinOps Burn ($/hr)",
      finOpsSubtitle: "Naive LeastAllocated On-Demand vs Karpenter Consolidated + Spot Right-Sizing",
      beforeLabel: "Fragmented Baseline",
      afterLabel: "Karpenter Consolidated",
      savingsBadge: "COST REDUCTION",
      annualRunRate: "Annualized Run-Rate Savings",
      poweredDownTag: "OFF",
    },
    binPackTab: {
      title: "Multi-Dimensional Vector Bin-Packing & MIG Partitioning",
      subtitle: "Live kube-scheduler Filter & Score pipeline across CPU, RAM GiB, GPU sockets, Taints, and MIG 1g.10gb / 3g.40gb slices.",
      pluginWeightsTitle: "Scoring Plugin Pipeline Weights",
      migComparisonTitle: "NVIDIA MIG Physical GPU Consolidation Impact",
      migPackedSummary: "MIG Packing ON: 6x 1g.10gb + 2x 3g.40gb compact onto 2 physical GPUs",
      migUnpackedSummary: "MIG Packing OFF: Each MIG pod strands an entire physical GPU socket",
      decisionsTableTitle: "Pod Placement & Weighted Score Audit",
      colPod: "Pod ID",
      colGroup: "PodGroup",
      colGpuMig: "GPU / MIG",
      colNode: "Bound Node",
      colNvLink: "NVLink Domain",
      colScore: "Win Score",
      colStatus: "Status",
      statusBound: "BOUND",
      statusPending: "PENDING",
      filterRejectionsTitle: "Filter Pipeline Rejections (Latest Cycle)",
    },
    gangTab: {
      title: "Kueue / Volcano Atomic Gang Scheduling & Karpenter Consolidation",
      subtitle: "Eliminate distributed training NCCL barrier deadlocks via all-or-nothing PodGroup reservation and automated idle-node reclamation.",
      clusterSizeLabel: "H100 Cluster Size (8-GPU Nodes)",
      allowPreemptionLabel: "Allow Priority Preemption",
      naiveHeader: "Naive Pod-by-Pod (No Gang)",
      atomicHeader: "Atomic Gang Scheduler (Kueue / Volcano)",
      admittedGangs: "Admitted Gangs",
      deadlockedGangs: "Deadlocked Gangs",
      wastedGpus: "Wasted Stuck GPUs",
      goodputPct: "Effective Goodput",
      preemptedPods: "Preempted Batch Pods",
      jobMatrixTitle: "PodGroup Admission Matrix",
      timelineTitle: "Scheduler Event Trace",
      karpenterLogTitle: "Karpenter Consolidation Action Ledger",
      colAction: "Action",
      colTarget: "Target",
      colMove: "Transition",
      colReason: "Controller Rationale",
      colSavings: "Savings ($/hr)",
    },
    yamlTab: {
      title: "Production Kubernetes Manifests Exporter",
      subtitle: "Generate cluster-ready Volcano PodGroup, Karpenter NodePool, EC2NodeClass, and MIG Deployment manifests.",
      namespaceLabel: "Target Namespace",
      podGroupLabel: "PodGroup Name",
      minMemberLabel: "Gang minMember",
      gpusPerPodLabel: "GPUs per Pod",
      gpuArchLabel: "Accelerator Family",
      migProfileLabel: "Inference MIG Profile",
      consolidateAfterLabel: "Karpenter consolidateAfter (s)",
      enableSpotLabel: "Enable Spot + On-Demand Mix",
      copyBtn: "Copy YAML",
      copiedBtn: "Copied to Clipboard",
      downloadBtn: "Download .yaml",
      docsIncludedTitle: "Bundled Kubernetes API Objects",
    },
    footer: {
      engineNote: "Deterministic 1:1 .NET 10 + TypeScript Scheduler Twin",
      stackNote: "Cloud Platform Graphite | Zero-Dependency Browser Simulation | Strict OWASP CSP",
    },
  },
  vi: {
    brandTitle: "FORGE K8S SCHEDULER",
    brandSubtitle: "Lập Lịch Đóng Gói GPU Kubernetes 3D, Gang NVLink & Hợp Nhất Karpenter",
    milestoneBadge: "v3.0 CONTROL PLANE",
    tabs: {
      rack3d: "01 Tủ Rack GPU 3D",
      binPacking: "02 Đóng Gói Vector & MIG",
      gangKarpenter: "03 Lập Lịch Gang & Karpenter",
      yamlExport: "04 Xuất YAML K8s",
    },
    scenarios: {
      "llm-training-mig-mix": {
        label: "Huấn Luyện LLM + Suy Luận MIG",
        desc: "Gang NVLink 16-GPU Llama-3 70B FSDP + DeepSeek B200 FP4 + 6x MIG 1g.10gb & 2x MIG 3g.40gb",
      },
      "multi-tenant-deadlock": {
        label: "Tải Chống Deadlock Đa Khách Thuê",
        desc: "Gang Mixtral 16-GPU + Code-LLM 8-GPU cạnh tranh + B200 MoE + lát cắt MIG đa tenant",
      },
      "b200-nvlink5-burst": {
        label: "Bùng Nổ Blackwell B200 NVLink-5",
        desc: "Khay Blackwell 405B FP4 1800 GB/s NVLink-5 + H100 LoRA serving + Audio Whisper MIG",
      },
      "spot-finops-consolidate": {
        label: "Tối Ưu FinOps Spot & Hợp Nhất",
        desc: "Tác vụ batch tổng hợp dữ liệu + đánh giá MMLU + OCR MIG dồn lên node Spot p5.48xlarge",
      },
    },
    controls: {
      scenarioLabel: "Kịch Bản Tải Công Việc",
      clusterModeLabel: "Chế Độ Lập Lịch",
      modeFragmented: "LeastAllocated Mặc Định (Phân Mảnh)",
      modeConsolidated: "MostAllocated + Gang + Karpenter",
      spotRightSizing: "Chuyển Đổi Node Spot Karpenter",
      nvLinkStrict: "Ưu Tiên Miền NVLink",
      migPacking: "Đóng Gói Lát Cắt MIG",
      gangAtomic: "Lập Lịch Gang Nguyên Tử Kueue",
      scoringPlugin: "Chiến Lược NodeResourcesFit",
      mostAllocated: "MostAllocated (Dồn Chặt)",
      leastAllocated: "LeastAllocated (Rải Đều)",
      cameraPresets: "Góc Nhìn Camera",
      camCluster: "CLUSTER",
      camNvLink: "NVLINK RACK",
      camTopDown: "TOP-DOWN",
      autoOrbit: "Tự Xoay",
      btnPause: "Tạm Dừng",
      btnPlay: "Chạy 3D",
      btnResetCam: "Đặt Lại Góc",
    },
    shortcuts: {
      buttonLabel: "Phím Tắt",
      title: "Phím Tắt Studio",
      tabs: "Chuyển đổi 4 thẻ lập lịch",
      playPause: "Chạy / Tạm dừng mô phỏng cụm 3D",
      resetCam: "Đặt lại góc máy tủ rack 3D",
      toggleLang: "Chuyển đổi ngôn ngữ EN / VI",
      toggleHelp: "Bật / Tắt bảng phím tắt",
      closeHint: "Nhấn Esc để đóng",
    },
    kpis: {
      activeNodes: "Node GPU Hoạt Động",
      poweredDown: "Đã Tắt Nguồn",
      gpuPackingUtil: "Hiệu Suất Đóng Gói GPU",
      hourlyFinOps: "Chi Phí Cloud / Giờ",
      monthlySavings: "Tiết Kiệm FinOps / Tháng",
      fragmentation: "Chỉ Số Phân Mảnh",
      nvLinkLocality: "Cục Bộ Gang NVLink",
      spotNodes: "Node Chuyển Spot",
      scheduledPods: "Pod Đã Lập Lịch",
    },
    scene: {
      title: "Cấu Trúc Cụm 3D Đa Tủ Rack H100 / B200 NVLink",
      subtitle: "Chọn khay máy chủ 8-GPU NVSwitch bất kỳ để kiểm tra khe GPU vật lý, lát cắt MIG và trạng thái nguồn Karpenter.",
      legendTraining: "Pod Gang / FSDP",
      legendNvLink: "Mạch NVLink",
      legendMig: "Lát Cắt MIG 1g/3g",
      legendIdle: "Khe GPU Trống",
      legendPoweredDown: "Karpenter Tắt Nguồn",
      legendFragmented: "Phân Mảnh Lãng Phí",
      inspectorTitle: "Thông Số Node Đang Chọn",
      inspectorHint: "Chọn node bên dưới hoặc nhấp trực tiếp trong 3D",
      nodeStatusActive: "ĐANG CHẠY",
      nodeStatusOff: "ĐÃ TẮT NGUỒN",
      slotsTitle: "Ma Trận 8 Khe GPU NVSwitch",
      fallbackTitle: "Sơ Đồ Rack 2D Dự Phòng (Không Có WebGL)",
    },
    charts: {
      utilTitle: "Hiệu Suất Đóng Gói GPU & RAM Cụm (%)",
      utilSubtitle: "Mật độ tính toán từng node trên khay H100 SXM5 và B200 SXM6 đang hoạt động",
      gpuSeries: "Tải GPU %",
      ramSeries: "Tải RAM %",
      finOpsTitle: "Chi Phí Cloud FinOps Theo Giờ ($/giờ)",
      finOpsSubtitle: "So sánh LeastAllocated On-Demand phân mảnh với Karpenter Hợp Nhất + Spot",
      beforeLabel: "Phân Mảnh Ban Đầu",
      afterLabel: "Karpenter Đã Hợp Nhất",
      savingsBadge: "TIẾT KIỆM CHI PHÍ",
      annualRunRate: "Dự Toán Tiết Kiệm Mỗi Năm",
      poweredDownTag: "TẮT",
    },
    binPackTab: {
      title: "Đóng Gói Vector Đa Chiều & Phân Vùng MIG",
      subtitle: "Luồng Filter & Score của kube-scheduler trên CPU, RAM GiB, khe GPU, Taints và lát cắt MIG 1g.10gb / 3g.40gb.",
      pluginWeightsTitle: "Trọng Số Các Plugin Chấm Điểm",
      migComparisonTitle: "Tác Động Hợp Nhất GPU Vật Lý NVIDIA MIG",
      migPackedSummary: "Bật Đóng Gói MIG: 6x 1g.10gb + 2x 3g.40gb dồn gọn vào 2 GPU vật lý",
      migUnpackedSummary: "Tắt Đóng Gói MIG: Mỗi pod MIG chiếm trọn 1 GPU vật lý gây lãng phí",
      decisionsTableTitle: "Kiểm Toán Phân Bổ Pod & Điểm Số Plugin",
      colPod: "Mã Pod",
      colGroup: "Nhóm Gang",
      colGpuMig: "GPU / MIG",
      colNode: "Node Gán",
      colNvLink: "Miền NVLink",
      colScore: "Điểm Thắng",
      colStatus: "Trạng Thái",
      statusBound: "ĐÃ GÁN",
      statusPending: "CHỜ",
      filterRejectionsTitle: "Từ Chối Tại Bộ Lọc Filter (Chu Kỳ Gần Nhất)",
    },
    gangTab: {
      title: "Lập Lịch Gang Nguyên Tử Kueue / Volcano & Hợp Nhất Karpenter",
      subtitle: "Loại bỏ hoàn toàn deadlock hàng rào NCCL khi huấn luyện phân tán bằng đặt chỗ PodGroup tất-cả-hoặc-không và thu hồi node rảnh.",
      clusterSizeLabel: "Quy Mô Cụm H100 (Số Node 8-GPU)",
      allowPreemptionLabel: "Cho Phép Thu Hồi Ưu Tiên (Preemption)",
      naiveHeader: "Lập Lịch Từng Pod Mặc Định (Không Gang)",
      atomicHeader: "Lập Lịch Gang Nguyên Tử (Kueue / Volcano)",
      admittedGangs: "Gang Được Chạy",
      deadlockedGangs: "Gang Bị Deadlock",
      wastedGpus: "GPU Kẹt Lãng Phí",
      goodputPct: "Thông Lượng Hữu Ích",
      preemptedPods: "Pod Batch Bị Thu Hồi",
      jobMatrixTitle: "Ma Trận Tiếp Nhận PodGroup",
      timelineTitle: "Nhật Ký Sự Kiện Bộ Lập Lịch",
      karpenterLogTitle: "Sổ Cái Hành Động Hợp Nhất Karpenter",
      colAction: "Hành Động",
      colTarget: "Đối Tượng",
      colMove: "Chuyển Đổi",
      colReason: "Lý Do Bộ Điều Khiển",
      colSavings: "Tiết Kiệm ($/giờ)",
    },
    yamlTab: {
      title: "Trình Xuất Manifest Kubernetes Chuẩn Production",
      subtitle: "Sinh tài liệu YAML đa đối tượng gồm Volcano PodGroup, Karpenter NodePool, EC2NodeClass và Deployment MIG.",
      namespaceLabel: "Namespace Đích",
      podGroupLabel: "Tên PodGroup",
      minMemberLabel: "Số Thành Viên Gang (minMember)",
      gpusPerPodLabel: "Số GPU / Pod",
      gpuArchLabel: "Dòng GPU Tăng Tốc",
      migProfileLabel: "Cấu Hình MIG Suy Luận",
      consolidateAfterLabel: "Thời Gian Chờ Hợp Nhất Karpenter (giây)",
      enableSpotLabel: "Bật Kết Hợp Spot + On-Demand",
      copyBtn: "Sao Chép YAML",
      copiedBtn: "Đã Sao Chép",
      downloadBtn: "Tải Tệp .yaml",
      docsIncludedTitle: "Đối Tượng API Kubernetes Đi Kèm",
    },
    footer: {
      engineNote: "Bản Sao Số Bộ Lập Lịch 1:1 .NET 10 + TypeScript",
      stackNote: "Cloud Platform Graphite | Mô Phỏng Trình Duyệt Không Phụ Thuộc | Strict OWASP CSP",
    },
  },
};
