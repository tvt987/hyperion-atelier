export type Locale = "en" | "vi";

export interface Translations {
  brandTitle: string;
  brandSubtitle: string;
  twinBadge: string;
  scenarios: Record<string, { label: string; desc: string }>;
  controls: {
    scenario: string;
    schedulerMode: string;
    modeConsolidated: string;
    modeFragmented: string;
    spotToggle: string;
    cameraViews: string;
    camHero: string;
    camSled: string;
    camMig: string;
    camTopDown: string;
    lightingTitle: string;
    lightDaylight: string;
    lightInspection: string;
    lightTwilight: string;
    sledSelect: string;
    drainNodeBtn: string;
    clearDrainBtn: string;
    taintFieldsBtn: string;
    heatmapBtn: string;
    pauseBtn: string;
    playBtn: string;
    resetBtn: string;
    orbitBtn: string;
    tourBtn: string;
    tourNextBtn: string;
    soundOffBtn: string;
    soundOnBtn: string;
    ctrlZoomHint: string;
    workbenchBtn: string;
  };
  kpis: {
    hourlyBurn: string;
    gpuPacking: string;
    strandingRatio: string;
    nvLinkLocality: string;
    activeNodes: string;
    monthlySaved: string;
    migCompaction: string;
    pdbStatus: string;
  };
  legend: {
    fsdp: string;
    b200: string;
    mig: string;
    standby: string;
    taint: string;
  };
  hud: {
    slidOut: string;
    standbyGlass: string;
    pdbApproved: string;
    pdbBlocked: string;
    fallbackTitle: string;
  };
  activity: {
    eyebrow: string;
    autoCycleOn: string;
    autoCycleOff: string;
    phases: {
      intake: { label: string; status: string };
      binpack: { label: string; status: string };
      evict: { label: string; status: string };
      optimal: { label: string; status: string };
    };
  };
  tour: {
    eyebrow: string;
    stops: {
      "agv-kiosk": { label: string; shortLabel: string };
      "pod-crane": { label: string; shortLabel: string };
      "worker-evict": { label: string; shortLabel: string };
      "hall-overview": { label: string; shortLabel: string };
    };
  };
  workbench: {
    eyebrow: string;
    title: string;
    pdfBtn: string;
    tabFilter: string;
    tabMig: string;
    tabGangPdb: string;
    tabFinOps: string;
    tabYaml: string;
    filterTitle: string;
    filterSub: string;
    weightsTitle: string;
    strategyLabel: string;
    mostAllocated: string;
    leastAllocated: string;
    migPacking: string;
    gangAtomic: string;
    nvLinkStrict: string;
    colPod: string;
    colGroup: string;
    colGpuMig: string;
    colNode: string;
    colNvLink: string;
    colScore: string;
    colStatus: string;
    bound: string;
    pending: string;
    rejectionsTitle: string;
    migLabTitle: string;
    migLabSub: string;
    mig1gLabel: string;
    mig3gLabel: string;
    migPackedCard: string;
    migUnpackedCard: string;
    migSavedBadge: string;
    gangTitle: string;
    gangSub: string;
    clusterSize: string;
    preemption: string;
    naiveHeader: string;
    atomicHeader: string;
    admitted: string;
    deadlocked: string;
    wastedGpus: string;
    goodput: string;
    pdbTitle: string;
    pdbSub: string;
    colPdb: string;
    colWorkload: string;
    colQuorum: string;
    colAllowed: string;
    colResult: string;
    finOpsUtilTitle: string;
    finOpsUtilSub: string;
    finOpsBurnTitle: string;
    finOpsBurnSub: string;
    beforeLabel: string;
    afterLabel: string;
    annualRate: string;
    karpenterTitle: string;
    colAction: string;
    colTarget: string;
    colMove: string;
    colReason: string;
    colSavings: string;
    yamlTitle: string;
    yamlSub: string;
    nsLabel: string;
    pgLabel: string;
    minMemberLabel: string;
    gpusPerPodLabel: string;
    archLabel: string;
    migProfileLabel: string;
    consolidateAfterLabel: string;
    spotMixLabel: string;
    copyBtn: string;
    copiedBtn: string;
    downloadBtn: string;
  };
  shortcuts: {
    buttonLabel: string;
    title: string;
    playPause: string;
    resetCam: string;
    toggleLang: string;
    cameras: string;
    guidedTour: string;
    toggleSound: string;
    closeHint: string;
  };
  footer: {
    engineNote: string;
    stackNote: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    brandTitle: "FORGE K8S SCHEDULER",
    brandSubtitle: "MULTI-AZ GPU BIN-PACKING & KARPENTER",
    twinBadge: "DETERMINISTIC TWIN",
    scenarios: {
      "llm-training-mig-mix": {
        label: "LLM Training + MIG Mix",
        desc: "Llama-3 70B 16-GPU NVLink gang + B200 FP4 + 6x 1g.10gb & 2x 3g.40gb MIG",
      },
      "multi-tenant-deadlock": {
        label: "Multi-Tenant Deadlock",
        desc: "Competing Mixtral 16-GPU & Code-LLM 8-GPU gangs + B200 MoE",
      },
      "b200-nvlink5-burst": {
        label: "B200 NVLink-5 Burst",
        desc: "Blackwell 405B 1800 GB/s trays + H100 LoRA + Whisper MIG",
      },
      "spot-finops-consolidate": {
        label: "Spot FinOps Consolidate",
        desc: "Checkpointed batch + MMLU evals + OCR MIG packed onto Spot nodes",
      },
    },
    controls: {
      scenario: "WORKLOAD SCENARIO",
      schedulerMode: "SCHEDULER POLICY",
      modeConsolidated: "Bin-Pack + Karpenter",
      modeFragmented: "LeastAllocated Spread",
      spotToggle: "Spot Right-Sizing",
      cameraViews: "CAMERA CUTAWAY",
      camHero: "Aisle Hero",
      camSled: "Sled Slide-Out",
      camMig: "MIG Macro",
      camTopDown: "Top-Down",
      lightingTitle: "STUDIO LIGHTING",
      lightDaylight: "Daylight D65",
      lightInspection: "Studio 5000K",
      lightTwilight: "Audit Dusk",
      sledSelect: "8-GPU NVSWITCH SLEDS (CLICK IN 3D)",
      drainNodeBtn: "Drain Node (PDB)",
      clearDrainBtn: "Clear Drain",
      taintFieldsBtn: "Taint Fields",
      heatmapBtn: "Frag Heatmap",
      pauseBtn: "Pause",
      playBtn: "Play",
      resetBtn: "Reset",
      orbitBtn: "Orbit",
      tourBtn: "Tour",
      tourNextBtn: "Next",
      soundOffBtn: "Sound: OFF",
      soundOnBtn: "Sound: ON",
      ctrlZoomHint: "Ctrl+Wheel Zoom",
      workbenchBtn: "Engineering Workbench",
    },
    kpis: {
      hourlyBurn: "HOURLY BURN",
      gpuPacking: "GPU PACKING",
      strandingRatio: "STRANDING RATIO",
      nvLinkLocality: "NVLINK LOCALITY",
      activeNodes: "ACTIVE SLEDS",
      monthlySaved: "MONTHLY SAVED",
      migCompaction: "MIG COMPACTION",
      pdbStatus: "PDB DRAIN QUORUM",
    },
    legend: {
      fsdp: "FSDP / Gang",
      b200: "B200 NVL5",
      mig: "MIG Glass",
      standby: "Standby Off",
      taint: "Taint Field",
    },
    hud: {
      slidOut: "SLID OUT",
      standbyGlass: "KARPENTER STANDBY",
      pdbApproved: "PDB SAFE DRAIN",
      pdbBlocked: "PDB QUORUM BLOCKED",
      fallbackTitle: "2D Multi-AZ Topology Fallback (WebGL Unavailable)",
    },
    activity: {
      eyebrow: "LIVE CHOREOGRAPHY",
      autoCycleOn: "Auto-Cycle: ON",
      autoCycleOff: "Auto-Cycle: OFF",
      phases: {
        intake: {
          label: "01 Pod Intake",
          status: "Staging incoming GPU pods — AGV sled shuttle & thermal rail active",
        },
        binpack: {
          label: "02 Bin-Pack Crane",
          status: "Dual overhead gantry cranes & AGV fork packing GPU pods into optimal bays",
        },
        evict: {
          label: "03 Node Evict",
          status: "Hot node pressure alert on A1 — dual crane & AGV intercept rescue",
        },
        optimal: {
          label: "04 Optimal Pack",
          status: "99.2% GPU bin-packing density — emerald balance seal & AGV dock standby",
        },
      },
    },
    tour: {
      eyebrow: "GUIDED TOUR",
      stops: {
        "agv-kiosk": {
          label: "01 Autonomous Sled AGV & Control-Plane Kiosk",
          shortLabel: "01 Sled AGV & Kiosk",
        },
        "pod-crane": {
          label: "02 Dual Overhead Pod-Cranes & Thermal-Scan Rail",
          shortLabel: "02 Dual Pod-Cranes",
        },
        "worker-evict": {
          label: "03 GPU/Worker Node Racks & Eviction Zone",
          shortLabel: "03 Eviction Zone",
        },
        "hall-overview": {
          label: "04 Full Kubernetes Cluster Hall Overview",
          shortLabel: "04 Hall Overview",
        },
      },
    },
    workbench: {
      eyebrow: "DEEP KUBERNETES SCHEDULER WORKBENCH // 5 LABS",
      title: "Filter/Score Pipeline, MIG Lab, Gang/PDB Quorum, FinOps & YAML Export",
      pdfBtn: "A4 FinOps PDF",
      tabFilter: "01 Filter & Score",
      tabMig: "02 MIG Lab",
      tabGangPdb: "03 Gang & PDB",
      tabFinOps: "04 FinOps & Charts",
      tabYaml: "05 YAML & Audit",
      filterTitle: "Two-Phase kube-scheduler Filter & Weighted Score Inspector",
      filterSub: "Formula: 0.45*(0.20*CPU + 0.25*RAM + 0.55*GPU) + 0.25*NVLink + 0.15*Spread + 0.15*MIG",
      weightsTitle: "Scoring Plugin Weights",
      strategyLabel: "NodeResourcesFit",
      mostAllocated: "MostAllocated",
      leastAllocated: "LeastAllocated",
      migPacking: "MIG Packing",
      gangAtomic: "Atomic Gang",
      nvLinkStrict: "NVLink Strict",
      colPod: "Pod ID",
      colGroup: "PodGroup",
      colGpuMig: "GPU / MIG",
      colNode: "Bound Node",
      colNvLink: "NVLink Domain",
      colScore: "Score",
      colStatus: "Status",
      bound: "BOUND",
      pending: "PENDING",
      rejectionsTitle: "Filter Rejections (Latest Cycle)",
      migLabTitle: "NVIDIA MIG Physical GPU Compaction Lab",
      migLabSub: "Pack 1g.10gb (7/GPU) and 3g.40gb (2/GPU) cartridges onto shared physical H100 sockets.",
      mig1gLabel: "1g.10gb Pods",
      mig3gLabel: "3g.40gb Pods",
      migPackedCard: "MIG Packing ON",
      migUnpackedCard: "MIG Packing OFF",
      migSavedBadge: "GPUs SAVED",
      gangTitle: "Kueue / Volcano Atomic Gang Deadlock Eliminator",
      gangSub: "All-or-nothing PodGroup reservation prevents partial NCCL barrier deadlocks.",
      clusterSize: "H100 Nodes",
      preemption: "Priority Preemption",
      naiveHeader: "Naive Pod-by-Pod",
      atomicHeader: "Atomic Gang Scheduler",
      admitted: "Admitted",
      deadlocked: "Deadlocked",
      wastedGpus: "Stuck GPUs",
      goodput: "Goodput",
      pdbTitle: "PodDisruptionBudget (PDB) Safe Node Drain Quorum",
      pdbSub: "Evaluates minAvailable / maxUnavailable quorum and peer re-scheduling before eviction.",
      colPdb: "PDB Policy",
      colWorkload: "Workload",
      colQuorum: "Healthy -> After",
      colAllowed: "Allowed",
      colResult: "Quorum",
      finOpsUtilTitle: "Per-Sled GPU & Host RAM Packing Density (%)",
      finOpsUtilSub: "Active H100 SXM5 and Blackwell B200 SXM6 compute utilization",
      finOpsBurnTitle: "Hourly & 24h Cumulative FinOps Burn ($)",
      finOpsBurnSub: "Fragmented LeastAllocated vs Karpenter Consolidated + Spot",
      beforeLabel: "Fragmented Baseline",
      afterLabel: "Karpenter Consolidated",
      annualRate: "Annualized Savings",
      karpenterTitle: "Karpenter Consolidation Action Ledger",
      colAction: "Action",
      colTarget: "Target",
      colMove: "Transition",
      colReason: "Controller Rationale",
      colSavings: "Saved $/hr",
      yamlTitle: "Production Kubernetes Manifests & A4 Audit Exporter",
      yamlSub: "Generates Volcano PodGroup, Karpenter NodePool, EC2NodeClass & MIG Deployment.",
      nsLabel: "Namespace",
      pgLabel: "PodGroup",
      minMemberLabel: "minMember",
      gpusPerPodLabel: "GPUs / Pod",
      archLabel: "GPU Family",
      migProfileLabel: "MIG Profile",
      consolidateAfterLabel: "Consolidate (s)",
      spotMixLabel: "Spot + On-Demand",
      copyBtn: "Copy YAML",
      copiedBtn: "Copied",
      downloadBtn: "Download .yaml",
    },
    shortcuts: {
      buttonLabel: "Keys",
      title: "Studio Shortcuts",
      playPause: "Play / Pause 3D animation",
      resetCam: "Reset Aisle Hero camera",
      toggleLang: "Switch EN / VI locale",
      cameras: "Switch 4 camera cutaways",
      guidedTour: "Start / stop 4-stop guided tour",
      toggleSound: "Toggle K8s datacenter audio",
      closeHint: "Press Esc to close",
    },
    footer: {
      engineNote: "Deterministic 1:1 .NET 10 + TypeScript Scheduler Twin",
      stackNote: "Swiss Daylight Studio | Strict OWASP CSP | Zero External CDN",
    },
  },
  vi: {
    brandTitle: "FORGE K8S SCHEDULER",
    brandSubtitle: "ĐÓNG GÓI GPU ĐA VÙNG & KARPENTER",
    twinBadge: "BẢN SAO SỐ 1:1",
    scenarios: {
      "llm-training-mig-mix": {
        label: "Huấn Luyện LLM + MIG",
        desc: "Gang 16-GPU Llama-3 FSDP + B200 FP4 + 6x 1g.10gb & 2x 3g.40gb MIG",
      },
      "multi-tenant-deadlock": {
        label: "Deadlock Đa Khách Thuê",
        desc: "Gang Mixtral 16-GPU & Code-LLM 8-GPU cạnh tranh + B200 MoE",
      },
      "b200-nvlink5-burst": {
        label: "Bùng Nổ B200 NVLink-5",
        desc: "Khay Blackwell 405B 1800 GB/s + H100 LoRA + Whisper MIG",
      },
      "spot-finops-consolidate": {
        label: "Hợp Nhất FinOps Spot",
        desc: "Batch tổng hợp + đánh giá MMLU + OCR MIG dồn lên node Spot",
      },
    },
    controls: {
      scenario: "KỊCH BẢN TẢI GPU",
      schedulerMode: "CHÍNH SÁCH LẬP LỊCH",
      modeConsolidated: "Dồn Chặt + Karpenter",
      modeFragmented: "Rải Đều Phân Mảnh",
      spotToggle: "Chuyển Node Spot",
      cameraViews: "GÓC MÁY CẮT LỚP",
      camHero: "Toàn Cảnh",
      camSled: "Trượt Khay",
      camMig: "Cận MIG",
      camTopDown: "Từ Trên",
      lightingTitle: "ÁNH SÁNG STUDIO",
      lightDaylight: "Ngày D65",
      lightInspection: "Xưởng 5000K",
      lightTwilight: "Đêm Kiểm Toán",
      sledSelect: "KHAY 8-GPU NVSWITCH (NHẤP TRONG 3D)",
      drainNodeBtn: "Xả Node (PDB)",
      clearDrainBtn: "Hủy Xả",
      taintFieldsBtn: "Lớp Taint",
      heatmapBtn: "Bản Đồ Nhiệt",
      pauseBtn: "Dừng",
      playBtn: "Chạy",
      resetBtn: "Đặt Lại",
      orbitBtn: "Xoay",
      tourBtn: "Tham Quan",
      tourNextBtn: "Tiếp",
      soundOffBtn: "Âm Thanh: TẮT",
      soundOnBtn: "Âm Thanh: BẬT",
      ctrlZoomHint: "Ctrl+Cuộn Phóng",
      workbenchBtn: "Bàn Kỹ Thuật",
    },
    kpis: {
      hourlyBurn: "CHI PHÍ / GIỜ",
      gpuPacking: "MẬT ĐỘ GPU",
      strandingRatio: "TỶ LỆ KẸT GPU",
      nvLinkLocality: "CỤC BỘ NVLINK",
      activeNodes: "KHAY HOẠT ĐỘNG",
      monthlySaved: "TIẾT KIỆM THÁNG",
      migCompaction: "NÉN GPU MIG",
      pdbStatus: "QUORUM XẢ PDB",
    },
    legend: {
      fsdp: "Gang FSDP",
      b200: "B200 NVL5",
      mig: "Kính MIG",
      standby: "Chờ Tắt",
      taint: "Rào Taint",
    },
    hud: {
      slidOut: "ĐÃ TRƯỢT RA",
      standbyGlass: "KARPENTER ĐÃ TẮT",
      pdbApproved: "PDB CHO PHÉP XẢ",
      pdbBlocked: "PDB CHẶN QUORUM",
      fallbackTitle: "Sơ Đồ 2D Dự Phòng (WebGL Không Khả Dụng)",
    },
    activity: {
      eyebrow: "ĐẠO DIỄN CỤM 3D",
      autoCycleOn: "Tự Động: BẬT",
      autoCycleOff: "Tự Động: TẮT",
      phases: {
        intake: {
          label: "01 Tiếp Nhận Hàng Đợi Pod",
          status: "Đang quét Pod GPU vào khoang chờ — robot AGV & thanh quét nhiệt sẵn sàng",
        },
        binpack: {
          label: "02 Cần Trục Xếp Pod GPU",
          status: "Cầu trục kép & xe AGV nâng khay đang xếp Pod vào khoang GPU tối ưu",
        },
        evict: {
          label: "03 Di Tản Khẩn Cấp Node Lỗi",
          status: "Cảnh báo quá tải node A1 — cầu trục kép & robot AGV ứng cứu tức thì",
        },
        optimal: {
          label: "04 Tối Ưu Hóa Cụm 99%",
          status: "Đạt mật độ GPU 99.2% — ấn ngọc lục bảo kích hoạt & AGV về trạm chờ",
        },
      },
    },
    tour: {
      eyebrow: "THAM QUAN 3D",
      stops: {
        "agv-kiosk": {
          label: "01 Robot AGV Khay GPU & Trạm Điều Phối Cụm",
          shortLabel: "01 AGV & Trạm Kiosk",
        },
        "pod-crane": {
          label: "02 Cầu Trục Pod Kép & Thanh Quét Nhiệt Quang Học",
          shortLabel: "02 Cầu Trục Kép",
        },
        "worker-evict": {
          label: "03 Dãy Rack GPU & Vùng Di Tản Node",
          shortLabel: "03 Vùng Di Tản",
        },
        "hall-overview": {
          label: "04 Toàn Cảnh Trung Tâm Dữ Liệu K8s",
          shortLabel: "04 Toàn Cảnh Cụm",
        },
      },
    },
    workbench: {
      eyebrow: "BÀN KỸ THUẬT LẬP LỊCH KUBERNETES // 5 PHÒNG LAB",
      title: "Bộ Lọc Filter/Score, Nén MIG, Gang/PDB, FinOps & Xuất YAML",
      pdfBtn: "PDF Kiểm Toán A4",
      tabFilter: "01 Filter & Score",
      tabMig: "02 Nén MIG",
      tabGangPdb: "03 Gang & PDB",
      tabFinOps: "04 FinOps",
      tabYaml: "05 YAML & PDF",
      filterTitle: "Kiểm Toán Bộ Lọc Filter & Điểm Số Trọng Số kube-scheduler",
      filterSub: "Công thức: 0.45*(0.20*CPU + 0.25*RAM + 0.55*GPU) + 0.25*NVLink + 0.15*Spread + 0.15*MIG",
      weightsTitle: "Trọng Số Plugin Chấm Điểm",
      strategyLabel: "NodeResourcesFit",
      mostAllocated: "MostAllocated",
      leastAllocated: "LeastAllocated",
      migPacking: "Đóng Gói MIG",
      gangAtomic: "Gang Nguyên Tử",
      nvLinkStrict: "Khóa NVLink",
      colPod: "Mã Pod",
      colGroup: "Nhóm Gang",
      colGpuMig: "GPU / MIG",
      colNode: "Node Gán",
      colNvLink: "Miền NVLink",
      colScore: "Điểm",
      colStatus: "Trạng Thái",
      bound: "ĐÃ GÁN",
      pending: "CHỜ",
      rejectionsTitle: "Từ Chối Tại Bộ Lọc Filter",
      migLabTitle: "Phòng Thí Nghiệm Nén GPU Vật Lý NVIDIA MIG",
      migLabSub: "Nén lát cắt 1g.10gb (7/GPU) và 3g.40gb (2/GPU) vào chung GPU H100 vật lý.",
      mig1gLabel: "Pod 1g.10gb",
      mig3gLabel: "Pod 3g.40gb",
      migPackedCard: "Bật Nén MIG",
      migUnpackedCard: "Tắt Nén MIG",
      migSavedBadge: "GPU TIẾT KIỆM",
      gangTitle: "Triệt Tiêu Deadlock Gang Nguyên Tử Kueue / Volcano",
      gangSub: "Đặt chỗ PodGroup tất-cả-hoặc-không loại bỏ tắc nghẽn rào chắn NCCL.",
      clusterSize: "Số Node H100",
      preemption: "Thu Hồi Ưu Tiên",
      naiveHeader: "Từng Pod Mặc Định",
      atomicHeader: "Gang Nguyên Tử",
      admitted: "Đã Chạy",
      deadlocked: "Bị Deadlock",
      wastedGpus: "GPU Bị Kẹt",
      goodput: "Thông Lượng",
      pdbTitle: "Kiểm Định Quorum Xả Node An Toàn (PodDisruptionBudget)",
      pdbSub: "Kiểm tra minAvailable / maxUnavailable và năng lực di trú trước khi xả node.",
      colPdb: "Chính Sách PDB",
      colWorkload: "Tải Ứng Dụng",
      colQuorum: "Khỏe -> Còn",
      colAllowed: "Cho Phép",
      colResult: "Kết Quả",
      finOpsUtilTitle: "Mật Độ Đóng Gói GPU & RAM Theo Khay (%)",
      finOpsUtilSub: "Hiệu suất trên từng khay H100 SXM5 và Blackwell B200 SXM6",
      finOpsBurnTitle: "Chi Phí Cloud FinOps Theo Giờ & 24h ($)",
      finOpsBurnSub: "So sánh Phân Mảnh ban đầu với Hợp Nhất Karpenter + Spot",
      beforeLabel: "Phân Mảnh Ban Đầu",
      afterLabel: "Karpenter Hợp Nhất",
      annualRate: "Tiết Kiệm Mỗi Năm",
      karpenterTitle: "Sổ Cái Hành Động Hợp Nhất Karpenter",
      colAction: "Hành Động",
      colTarget: "Đối Tượng",
      colMove: "Chuyển Đổi",
      colReason: "Lý Do Bộ Điều Khiển",
      colSavings: "Giảm $/giờ",
      yamlTitle: "Xuất Manifest Kubernetes & Báo Cáo Kiểm Toán A4",
      yamlSub: "Sinh tự động Volcano PodGroup, Karpenter NodePool, EC2NodeClass & MIG Deployment.",
      nsLabel: "Namespace",
      pgLabel: "PodGroup",
      minMemberLabel: "minMember",
      gpusPerPodLabel: "GPU / Pod",
      archLabel: "Dòng GPU",
      migProfileLabel: "Cấu Hình MIG",
      consolidateAfterLabel: "Chờ Hợp Nhất (s)",
      spotMixLabel: "Kết Hợp Spot",
      copyBtn: "Chép YAML",
      copiedBtn: "Đã Chép",
      downloadBtn: "Tải .yaml",
    },
    shortcuts: {
      buttonLabel: "Phím",
      title: "Phím Tắt Studio",
      playPause: "Chạy / Dừng mô phỏng 3D",
      resetCam: "Đặt lại góc máy Toàn Cảnh",
      toggleLang: "Đổi ngôn ngữ EN / VI",
      cameras: "Chuyển 4 góc máy cắt lớp",
      guidedTour: "Bật / tắt tham quan 4 góc máy",
      toggleSound: "Bật / tắt âm thanh trung tâm dữ liệu",
      closeHint: "Nhấn Esc để đóng",
    },
    footer: {
      engineNote: "Bản Sao Số Bộ Lập Lịch 1:1 .NET 10 + TypeScript",
      stackNote: "Studio Ánh Sáng Thụy Sĩ | OWASP CSP Nghiêm Ngặt | Không CDN Ngoài",
    },
  },
};
