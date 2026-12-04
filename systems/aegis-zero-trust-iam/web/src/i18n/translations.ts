export type Locale = "en" | "vi";

export interface TranslationPack {
  brandTitle: string;
  brandSubtitle: string;
  vaultBadge: string;
  tabs: {
    graph3d: string;
    rebac: string;
    breach: string;
    policyExport: string;
  };
  kpis: {
    blastReduction: string;
    crownJewelsSafe: string;
    svidTtl: string;
    passkeyScore: string;
    avoidedLoss: string;
    containmentTime: string;
  };
  scene: {
    injectStolenCred: string;
    clearBreach: string;
    breachActive: string;
    steadyMtls: string;
    compromisedIdentity: string;
    architectureMode: string;
    authFactor: string;
    svidRotationTtl: string;
    modeZeroTrust: string;
    modePartialRbac: string;
    modeFlatVpn: string;
    cameraGraph: string;
    cameraBreachRing: string;
    cameraCrownVault: string;
    resetView: string;
    legendEdge: string;
    legendGateway: string;
    legendService: string;
    legendVault: string;
    legendHsm: string;
    legendBlocked: string;
    blockedEventsTitle: string;
    noBlockedFlatVpn: string;
    webglFallbackTitle: string;
    webglFallbackSub: string;
  };
  rebac: {
    title: string;
    subtitle: string;
    subjectLabel: string;
    relationLabel: string;
    objectLabel: string;
    mtlsVerified: string;
    passkeyAal3: string;
    svidTtlLabel: string;
    evaluateBtn: string;
    presetCycleTest: string;
    presetContractorDeny: string;
    presetBobTransitive: string;
    presetAliceHsm: string;
    addTupleTitle: string;
    addTupleBtn: string;
    resetTuplesBtn: string;
    decisionAllowed: string;
    decisionDenied: string;
    proofTraceTitle: string;
    activeTuplesTitle: string;
    cycleGuardActive: string;
    cycleGuardClean: string;
    visitedNodes: string;
    evalLatency: string;
  };
  breach: {
    title: string;
    subtitle: string;
    blastChartTitle: string;
    svidChartTitle: string;
    flatVpnLabel: string;
    zeroTrustLabel: string;
    assetsReached: string;
    crownJewelsReached: string;
    phishingTableTitle: string;
    colMethod: string;
    colNist: string;
    colPhishing: string;
    colAitm: string;
    colOriginBound: string;
    yesOrigin: string;
    noOrigin: string;
    attackTraceTitle: string;
    blockedGatesTitle: string;
  };
  exportTab: {
    title: string;
    subtitle: string;
    trustDomainLabel: string;
    maxSvidTtlLabel: string;
    requireFido2Label: string;
    enforceMtlsLabel: string;
    copyBtn: string;
    copiedBtn: string;
    downloadBtn: string;
    tabOpenFga: string;
    tabRego: string;
    tabSpiffe: string;
  };
  shortcuts: {
    title: string;
    subtitle: string;
    tabs: string;
    toggleBreach: string;
    resetCamera: string;
    toggleLang: string;
    openHelp: string;
    closeHelp: string;
    closeBtn: string;
  };
  footer: {
    specLine: string;
    keyboardHint: string;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationPack> = {
  en: {
    brandTitle: "Aegis Zero-Trust IAM",
    brandSubtitle:
      "3D SPIFFE mTLS Identity Graph, Google Zanzibar ReBAC Engine & Lateral-Movement Blast-Radius Containment Twin",
    vaultBadge: "SWISS VAULT v3.0",
    tabs: {
      graph3d: "01 3D Identity & Trust Graph",
      rebac: "02 Zanzibar ReBAC Evaluator",
      breach: "03 Breach & Blast Radius",
      policyExport: "04 Rego / OpenFGA Export",
    },
    kpis: {
      blastReduction: "Blast-Radius Reduction",
      crownJewelsSafe: "Crown Jewels Contained",
      svidTtl: "SPIFFE X.509 SVID TTL",
      passkeyScore: "FIDO2 Phishing Resistance",
      avoidedLoss: "Avoided Breach Exposure",
      containmentTime: "Mean Containment Time",
    },
    scene: {
      injectStolenCred: "Inject Stolen Credential",
      clearBreach: "Restore Steady mTLS",
      breachActive: "ACTIVE LATERAL ATTACK SIMULATION",
      steadyMtls: "VERIFIED SPIFFE mTLS MESH",
      compromisedIdentity: "Compromised Identity",
      architectureMode: "Security Architecture",
      authFactor: "Stolen Auth Factor",
      svidRotationTtl: "SVID Rotation TTL",
      modeZeroTrust: "Zero-Trust (SPIFFE + ReBAC)",
      modePartialRbac: "Partial RBAC (No ReBAC)",
      modeFlatVpn: "Flat Perimeter VPN (Legacy)",
      cameraGraph: "GRAPH",
      cameraBreachRing: "BREACH RING",
      cameraCrownVault: "CROWN VAULT",
      resetView: "Reset Camera",
      legendEdge: "Edge Identity",
      legendGateway: "Zero-Trust PEP",
      legendService: "SPIFFE Service",
      legendVault: "Crown Vault",
      legendHsm: "Citadel HSM",
      legendBlocked: "Containment Block",
      blockedEventsTitle: "SPIFFE / ReBAC Containment Intercepts",
      noBlockedFlatVpn:
        "Flat Perimeter VPN active: 0 internal intercepts. Attacker pivots freely across all 22 infrastructure assets and 11 crown-jewel vaults.",
      webglFallbackTitle: "Swiss Vault Architectural Topology (SVG Fallback)",
      webglFallbackSub:
        "Hardware WebGL context unavailable; displaying deterministic concentric identity graph.",
    },
    rebac: {
      title: "Google Zanzibar / OpenFGA ReBAC Relation-Tuple Evaluator",
      subtitle:
        "Deterministic DFS/BFS tuple traversal with userset rewriting, computed relation hierarchy, TTU inheritance, cryptographic caveats, and cycle guard.",
      subjectLabel: "Subject (Principal)",
      relationLabel: "Relation",
      objectLabel: "Target Object",
      mtlsVerified: "SPIFFE mTLS Verified",
      passkeyAal3: "FIDO2 Passkey AAL3 Verified",
      svidTtlLabel: "SVID TTL (min)",
      evaluateBtn: "Evaluate Check()",
      presetCycleTest: "Test Cycle Guard",
      presetContractorDeny: "Contractor -> KMS (Deny)",
      presetBobTransitive: "Bob -> Ledger DB (Transitive)",
      presetAliceHsm: "Alice -> Root HSM (Passkey)",
      addTupleTitle: "Inject Custom Relation Tuple",
      addTupleBtn: "Add Tuple",
      resetTuplesBtn: "Reset Defaults",
      decisionAllowed: "ALLOWED",
      decisionDenied: "DENIED",
      proofTraceTitle: "Cryptographic Derivation Proof Trace",
      activeTuplesTitle: "Active Zanzibar Relation Tuple Store",
      cycleGuardActive: "CYCLE DETECTED & BROKEN",
      cycleGuardClean: "ACYCLIC GRAPH",
      visitedNodes: "Visited Nodes",
      evalLatency: "Eval Latency",
    },
    breach: {
      title: "Lateral-Movement Attack-Graph BFS & SVID Exposure Analytics",
      subtitle:
        "Quantitative comparison between Flat Perimeter VPN (90d static keys) and Zero-Trust Micro-Segmented SPIFFE mTLS + Zanzibar ReBAC (15m SVID).",
      blastChartTitle: "Reachable Asset Blast Radius: Flat VPN vs Zero-Trust SPIFFE+ReBAC",
      svidChartTitle: "SPIFFE SVID Rotation Exposure Window (15m vs 60m vs 24h vs 90d)",
      flatVpnLabel: "Flat Perimeter VPN",
      zeroTrustLabel: "Zero-Trust SPIFFE+ReBAC",
      assetsReached: "Infrastructure Assets",
      crownJewelsReached: "Crown-Jewel Vaults",
      phishingTableTitle: "NIST SP 800-63B Phishing-Resistance & Origin-Binding Matrix",
      colMethod: "Authentication Method",
      colNist: "NIST Assurance",
      colPhishing: "Phishing Score",
      colAitm: "AiTM Resistance",
      colOriginBound: "Origin Bound",
      yesOrigin: "TLS ORIGIN BOUND",
      noOrigin: "PHISHABLE",
      attackTraceTitle: "Reachable Blast-Radius Paths (Active Mode)",
      blockedGatesTitle: "Policy Enforcement Blocks (Active Mode)",
    },
    exportTab: {
      title: "Executable Policy-as-Code Exporter (OPA Rego v1, OpenFGA 1.1, SPIFFE Bundle)",
      subtitle:
        "Live GitOps-ready policy artifacts synchronized with your trust domain, X.509 SVID rotation ceiling, FIDO2 step-up enforcement, and Zanzibar tuple store.",
      trustDomainLabel: "SPIFFE Trust Domain",
      maxSvidTtlLabel: "Max X.509 SVID TTL (min)",
      requireFido2Label: "Require FIDO2 Passkey AAL3 on Crown Jewels",
      enforceMtlsLabel: "Enforce SPIFFE mTLS on All East-West Hops",
      copyBtn: "Copy Artifact",
      copiedBtn: "Copied",
      downloadBtn: "Download File",
      tabOpenFga: "OpenFGA 1.1 DSL",
      tabRego: "OPA Rego v1",
      tabSpiffe: "SPIFFE Trust Bundle JSON",
    },
    shortcuts: {
      title: "Vault Console Keyboard Shortcuts",
      subtitle: "Input-guarded controls active across all tabs",
      tabs: "Switch between Tabs 01 - 04",
      toggleBreach: "Toggle Stolen Credential Breach Simulation",
      resetCamera: "Reset 3D Vault Camera Preset",
      toggleLang: "Switch Language (EN / VI)",
      openHelp: "Toggle Keyboard Shortcut Legend",
      closeHelp: "Close Active Overlay",
      closeBtn: "Close",
    },
    footer: {
      specLine:
        "Aegis Zero-Trust IAM v3.0 | .NET 10 Policy Engine + React 19 / Three.js Digital Twin | 0 Static Secrets | SPIFFE + Zanzibar ReBAC",
      keyboardHint: "Press ? for shortcuts",
    },
  },
  vi: {
    brandTitle: "Aegis Zero-Trust IAM",
    brandSubtitle:
      "Đồ thị Danh tính 3D SPIFFE mTLS, Bộ quy tắc Google Zanzibar ReBAC & Mô phỏng Cô lập Bán kính Tấn công Ngang",
    vaultBadge: "KHO BẢO MẬT THỤY SĨ v3.0",
    tabs: {
      graph3d: "01 Đồ thị Danh tính 3D",
      rebac: "02 Bộ kiểm định Zanzibar ReBAC",
      breach: "03 Bán kính Tấn công & SVID",
      policyExport: "04 Xuất Rego / OpenFGA",
    },
    kpis: {
      blastReduction: "Giảm bán kính tấn công",
      crownJewelsSafe: "Kho báu được bảo vệ",
      svidTtl: "Vòng đời SPIFFE SVID",
      passkeyScore: "Chống Lừa đảo FIDO2",
      avoidedLoss: "Thiệt hại ngăn chặn được",
      containmentTime: "Thời gian cô lập trung bình",
    },
    scene: {
      injectStolenCred: "Tiêm Chứng thực Bị đánh cắp",
      clearBreach: "Khôi phục Lưới mTLS Ổn định",
      breachActive: "ĐANG MÔ PHỎNG TẤN CÔNG DI CHUYỂN NGANG",
      steadyMtls: "LƯỚI SPIFFE mTLS ĐÃ XÁC THỰC",
      compromisedIdentity: "Danh tính bị xâm nhập",
      architectureMode: "Kiến trúc Bảo mật",
      authFactor: "Phương thức Xác thực bị lộ",
      svidRotationTtl: "Chu kỳ Xoay vòng SVID",
      modeZeroTrust: "Zero-Trust (SPIFFE + ReBAC)",
      modePartialRbac: "RBAC Một phần (Không ReBAC)",
      modeFlatVpn: "VPN Vành đai Phẳng (Cũ)",
      cameraGraph: "TOÀN CẢNH",
      cameraBreachRing: "VÒNG CHẶN",
      cameraCrownVault: "KHO LÕI HSM",
      resetView: "Đặt lại Camera",
      legendEdge: "Danh tính Biên",
      legendGateway: "Cổng Kiểm soát PEP",
      legendService: "Dịch vụ SPIFFE",
      legendVault: "Kho Dữ liệu Lõi",
      legendHsm: "HSM Mật mã Gốc",
      legendBlocked: "Điểm Chặn Chính sách",
      blockedEventsTitle: "Các điểm chặn SPIFFE / ReBAC",
      noBlockedFlatVpn:
        "Chế độ VPN Phẳng đang bật: 0 điểm chặn nội bộ. Kẻ tấn công di chuyển tự do qua toàn bộ 22 tài sản hạ tầng và 11 kho dữ liệu lõi.",
      webglFallbackTitle: "Sơ đồ Kiến trúc Kho Bảo mật (Dự phòng SVG)",
      webglFallbackSub:
        "WebGL phần cứng không khả dụng; hiển thị đồ thị danh tính đồng tâm xác định.",
    },
    rebac: {
      title: "Bộ đánh giá Quan hệ Google Zanzibar / OpenFGA ReBAC",
      subtitle:
        "Duyệt đồ thị bộ quan hệ xác định với userset rewrite, phân cấp quyền suy diễn, kế thừa TTU, điều kiện mật mã và chống lặp vô hạn.",
      subjectLabel: "Chủ thể (Principal)",
      relationLabel: "Quan hệ (Relation)",
      objectLabel: "Đối tượng Mục tiêu",
      mtlsVerified: "Đã xác thực SPIFFE mTLS",
      passkeyAal3: "Đã xác thực FIDO2 Passkey AAL3",
      svidTtlLabel: "TTL của SVID (phút)",
      evaluateBtn: "Kiểm tra Check()",
      presetCycleTest: "Thử Chống Vòng lặp",
      presetContractorDeny: "Nhà thầu -> HSM (Từ chối)",
      presetBobTransitive: "Bob -> Ledger DB (Bắc cầu)",
      presetAliceHsm: "Alice -> Root HSM (Passkey)",
      addTupleTitle: "Thêm Bộ Quan hệ Tùy chỉnh",
      addTupleBtn: "Thêm Bộ",
      resetTuplesBtn: "Khôi phục Mặc định",
      decisionAllowed: "CHO PHÉP",
      decisionDenied: "TỪ CHỐI",
      proofTraceTitle: "Chuỗi Bằng chứng Suy diễn Mật mã",
      activeTuplesTitle: "Kho Bộ Quan hệ Zanzibar Hiện hành",
      cycleGuardActive: "ĐÃ PHÁT HIỆN & NGẮT VÒNG LẶP",
      cycleGuardClean: "ĐỒ THỊ PHI CHU TRÌNH",
      visitedNodes: "Nút đã duyệt",
      evalLatency: "Độ trễ Đánh giá",
    },
    breach: {
      title: "Phân tích Đồ thị Tấn công BFS & Cửa sổ Phơi bày SVID",
      subtitle:
        "So sánh định lượng giữa VPN Vành đai Phẳng (khóa tĩnh 90 ngày) và Zero-Trust Vi phân đoạn SPIFFE mTLS + Zanzibar ReBAC (SVID 15 phút).",
      blastChartTitle: "Bán kính Tài sản bị Xâm nhập: VPN Phẳng vs Zero-Trust SPIFFE+ReBAC",
      svidChartTitle: "Cửa sổ Phơi bày Chứng chỉ SPIFFE SVID (15p vs 60p vs 24g vs 90n)",
      flatVpnLabel: "VPN Vành đai Phẳng",
      zeroTrustLabel: "Zero-Trust SPIFFE+ReBAC",
      assetsReached: "Tài sản Hạ tầng",
      crownJewelsReached: "Kho Dữ liệu Lõi",
      phishingTableTitle: "Ma trận Chống Lừa đảo & Ràng buộc Nguồn NIST SP 800-63B",
      colMethod: "Phương thức Xác thực",
      colNist: "Cấp NIST",
      colPhishing: "Điểm Chống Phish",
      colAitm: "Chống AiTM",
      colOriginBound: "Ràng buộc TLS",
      yesOrigin: "RÀNG BUỘC GỐC TLS",
      noOrigin: "DỄ BỊ LỪA ĐẢO",
      attackTraceTitle: "Đường tấn công đến được (Chế độ hiện tại)",
      blockedGatesTitle: "Các cổng Chính sách đã chặn (Chế độ hiện tại)",
    },
    exportTab: {
      title: "Trình xuất Chính sách Thực thi (OPA Rego v1, OpenFGA 1.1, SPIFFE Bundle)",
      subtitle:
        "Xuất mã chính sách sẵn sàng cho GitOps đồng bộ trực tiếp với miền tin cậy, trần TTL X.509 SVID, bắt buộc FIDO2 và kho bộ quan hệ Zanzibar.",
      trustDomainLabel: "Miền Tin cậy SPIFFE",
      maxSvidTtlLabel: "Trần TTL X.509 SVID (phút)",
      requireFido2Label: "Bắt buộc FIDO2 Passkey AAL3 cho Kho lõi",
      enforceMtlsLabel: "Bắt buộc SPIFFE mTLS cho mọi kết nối nội bộ",
      copyBtn: "Sao chép Mã",
      copiedBtn: "Đã sao chép",
      downloadBtn: "Tải xuống Tệp",
      tabOpenFga: "OpenFGA 1.1 DSL",
      tabRego: "OPA Rego v1",
      tabSpiffe: "SPIFFE Trust Bundle JSON",
    },
    shortcuts: {
      title: "Phím tắt Bàn điều khiển Kho Bảo mật",
      subtitle: "Tự động bỏ qua khi đang nhập liệu trong ô input",
      tabs: "Chuyển giữa các Tab 01 - 04",
      toggleBreach: "Bật / Tắt Mô phỏng Chứng thực bị đánh cắp",
      resetCamera: "Đặt lại Góc nhìn Camera 3D",
      toggleLang: "Chuyển đổi Ngôn ngữ (EN / VI)",
      openHelp: "Mở / Đóng Bảng Phím tắt",
      closeHelp: "Đóng Lớp phủ đang mở",
      closeBtn: "Đóng",
    },
    footer: {
      specLine:
        "Aegis Zero-Trust IAM v3.0 | Bộ Chính sách .NET 10 + Bản sao số React 19 / Three.js | 0 Khóa tĩnh | SPIFFE + Zanzibar ReBAC",
      keyboardHint: "Nhấn ? để xem phím tắt",
    },
  },
};
