export type Locale = "en" | "vi";

export interface TranslationPack {
  brandTitle: string;
  brandSubtitle: string;
  vaultBadge: string;
  twinModeBadge: string;
  tabs: {
    graph3d: string;
    rebac: string;
    precedence: string;
    breach: string;
    policyExport: string;
  };
  kpis: {
    blastReduction: string;
    assetsReachedShort: string;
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
    modeZeroTrustShort: string;
    modePartialShort: string;
    modeFlatShort: string;
    cameraGraph: string;
    cameraBreachRing: string;
    cameraCrownVault: string;
    cameraTopDown: string;
    lightDaylight: string;
    lightDusk: string;
    cutawayBtn: string;
    resetView: string;
    zoomIn: string;
    zoomOut: string;
    ctrlWheelHint: string;
    clickNodeHint: string;
    selectedNodeTitle: string;
    simulateFromNode: string;
    inspectInWorkbench: string;
    docsLauncher: string;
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
    directorLabel: string;
    phaseSvidIssue: string;
    phaseMtlsVerify: string;
    phaseRogueTrap: string;
    phaseCitadelLock: string;
    autoCycleOn: string;
    autoCycleOff: string;
    tourBtn: string;
    tourStopBtn: string;
    tourStop01: string;
    tourStop02: string;
    tourStop03: string;
    tourStop04: string;
    soundOff: string;
    soundOn: string;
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
  precedence: {
    title: string;
    subtitle: string;
    presetExplicitDeny: string;
    presetAllowHsm: string;
    presetStaleTtl: string;
    presetRevokedChain: string;
    policyResultTitle: string;
    svidChainTitle: string;
    blastRiskScoreLabel: string;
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
    printAuditPdf: string;
    tabOpenFga: string;
    tabRego: string;
    tabSpiffe: string;
  };
  shortcuts: {
    title: string;
    subtitle: string;
    tabs: string;
    toggleBreach: string;
    toggleCutaway: string;
    toggleLighting: string;
    resetCamera: string;
    toggleTour: string;
    toggleSound: string;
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
    brandSubtitle: "SPIFFE mTLS Citadel & Zanzibar ReBAC Policy Mesh",
    vaultBadge: "CITADEL v11",
    twinModeBadge: "DETERMINISTIC TWIN",
    tabs: {
      graph3d: "Citadel Stage",
      rebac: "Zanzibar ReBAC",
      precedence: "Policy & SVID Chain",
      breach: "Blast & Phishing",
      policyExport: "Rego / OpenFGA / PDF",
    },
    kpis: {
      blastReduction: "Blast Reduction",
      assetsReachedShort: "Assets Hit",
      crownJewelsSafe: "Crown Vaults Safe",
      svidTtl: "SVID TTL",
      passkeyScore: "FIDO2 Score",
      avoidedLoss: "Avoided Loss",
      containmentTime: "Containment",
    },
    scene: {
      injectStolenCred: "Inject Stolen Credential",
      clearBreach: "Restore Steady mTLS",
      breachActive: "ACTIVE LATERAL BREACH",
      steadyMtls: "VERIFIED SPIFFE mTLS",
      compromisedIdentity: "Compromised Identity",
      architectureMode: "Security Architecture",
      authFactor: "Stolen Auth Factor",
      svidRotationTtl: "SVID Rotation TTL",
      modeZeroTrust: "Zero-Trust (SPIFFE + ReBAC)",
      modePartialRbac: "Partial RBAC (No ReBAC)",
      modeFlatVpn: "Flat Perimeter VPN (Legacy)",
      modeZeroTrustShort: "Zero-Trust",
      modePartialShort: "Partial RBAC",
      modeFlatShort: "Flat VPN",
      cameraGraph: "Citadel Hero",
      cameraBreachRing: "Breach Ring",
      cameraCrownVault: "Crown HSM",
      cameraTopDown: "Top-Down",
      lightDaylight: "Daylight",
      lightDusk: "Audit Dusk",
      cutawayBtn: "Cutaway",
      resetView: "Reset",
      zoomIn: "Zoom In",
      zoomOut: "Zoom Out",
      ctrlWheelHint: "Drag 360° · Pan · Ctrl+Scroll",
      clickNodeHint: "Click any 3D monolith to mutate breach or inspect ReBAC",
      selectedNodeTitle: "Selected Monolith",
      simulateFromNode: "Breach From Node",
      inspectInWorkbench: "Policy Workbench",
      docsLauncher: "Docs & Tech",
      legendEdge: "Edge ID",
      legendGateway: "PEP Gateway",
      legendService: "SPIFFE Mesh",
      legendVault: "Crown Vault",
      legendHsm: "Citadel HSM",
      legendBlocked: "Bulkhead Block",
      blockedEventsTitle: "Containment Intercepts",
      noBlockedFlatVpn:
        "Flat VPN active: 0 internal blocks. Lateral movement reaches all 22 assets and 11 crown vaults.",
      webglFallbackTitle: "Swiss Citadel Topology (SVG Fallback)",
      webglFallbackSub: "Hardware WebGL unavailable; rendering deterministic concentric vault.",
      directorLabel: "LIVE CHOREOGRAPHY",
      phaseSvidIssue: "01 SVID Courier",
      phaseMtlsVerify: "02 Hex-Laser Gate",
      phaseRogueTrap: "03 Quarantine Drop",
      phaseCitadelLock: "04 Key Rotate & Seal",
      autoCycleOn: "Auto-Cycle: ON",
      autoCycleOff: "Auto-Cycle: OFF",
      tourBtn: "Tour",
      tourStopBtn: "Stop Tour",
      tourStop01: "01 Twin Hex-Laser Turrets & Optical SVID Gate",
      tourStop02: "02 SPIFFE CA Vault & Courier Transit Arc",
      tourStop03: "03 Drop-Down Magnetic Quarantine Vault Cage",
      tourStop04: "04 Zero-Trust Citadel & Key Rotation Seal",
      soundOff: "Sound: OFF",
      soundOn: "Sound: ON",
    },
    rebac: {
      title: "Google Zanzibar / OpenFGA ReBAC Evaluator",
      subtitle:
        "Deterministic tuple graph check (direct -> userset -> computed -> TTU) with cryptographic caveats and cycle guard.",
      subjectLabel: "Subject",
      relationLabel: "Relation",
      objectLabel: "Target Object",
      mtlsVerified: "SPIFFE mTLS Verified",
      passkeyAal3: "FIDO2 Passkey AAL3",
      svidTtlLabel: "SVID TTL (min)",
      evaluateBtn: "Evaluate Check()",
      presetCycleTest: "Cycle Guard Test",
      presetContractorDeny: "Contractor -> HSM",
      presetBobTransitive: "Bob -> Ledger DB",
      presetAliceHsm: "Alice -> Root HSM",
      addTupleTitle: "Inject Relation Tuple",
      addTupleBtn: "Add Tuple",
      resetTuplesBtn: "Reset Defaults",
      decisionAllowed: "ALLOWED",
      decisionDenied: "DENIED",
      proofTraceTitle: "Cryptographic Proof Trace",
      activeTuplesTitle: "Active Zanzibar Tuple Store",
      cycleGuardActive: "CYCLE BROKEN",
      cycleGuardClean: "ACYCLIC GRAPH",
      visitedNodes: "Visited",
      evalLatency: "Latency",
    },
    precedence: {
      title: "RBAC/ABAC Explicit-Deny Matrix & SPIFFE X.509 SVID Chain Verifier",
      subtitle:
        "Strict Explicit Deny > Allow > Default Deny precedence and X.509 mTLS root-pinning verified 1:1 with .NET 10.",
      presetExplicitDeny: "Explicit Deny Override",
      presetAllowHsm: "HSM Quorum AAL3 Allow",
      presetStaleTtl: "Stale TTL Ceiling Block",
      presetRevokedChain: "Revoked SVID Chain",
      policyResultTitle: "Policy Precedence Verdict",
      svidChainTitle: "SPIFFE mTLS Chain Verification",
      blastRiskScoreLabel: "Weighted Graph Risk Score",
    },
    breach: {
      title: "Lateral-Movement Blast Radius & SVID Exposure Analytics",
      subtitle:
        "Flat Perimeter VPN (90d static keys) vs Zero-Trust SPIFFE mTLS + Zanzibar ReBAC (15m rotating SVID).",
      blastChartTitle: "Reachable Blast Radius: Flat VPN vs Zero-Trust",
      svidChartTitle: "SPIFFE SVID Rotation Exposure (15m vs 60m vs 24h vs 90d)",
      flatVpnLabel: "Flat VPN",
      zeroTrustLabel: "Zero-Trust",
      assetsReached: "Infra Assets",
      crownJewelsReached: "Crown Vaults",
      phishingTableTitle: "NIST SP 800-63B Phishing-Resistance Matrix",
      colMethod: "Auth Method",
      colNist: "NIST Level",
      colPhishing: "Phish Score",
      colAitm: "AiTM Resist",
      colOriginBound: "Origin Bound",
      yesOrigin: "TLS BOUND",
      noOrigin: "PHISHABLE",
      attackTraceTitle: "Reachable Paths",
      blockedGatesTitle: "Blocked Containment Gates",
    },
    exportTab: {
      title: "Policy-as-Code Exporter & A4 Zero-Trust Audit Dossier",
      subtitle:
        "GitOps-ready OPA Rego v1, OpenFGA 1.1 DSL, SPIFFE Trust Bundle JSON, and printable A4 Audit PDF.",
      trustDomainLabel: "SPIFFE Trust Domain",
      maxSvidTtlLabel: "Max X.509 SVID TTL",
      requireFido2Label: "Require FIDO2 AAL3 on Crown Vaults",
      enforceMtlsLabel: "Enforce SPIFFE mTLS East-West",
      copyBtn: "Copy Code",
      copiedBtn: "Copied",
      downloadBtn: "Download",
      printAuditPdf: "Print A4 Audit PDF",
      tabOpenFga: "OpenFGA 1.1 DSL",
      tabRego: "OPA Rego v1",
      tabSpiffe: "SPIFFE Bundle JSON",
    },
    shortcuts: {
      title: "Citadel Console Shortcuts",
      subtitle: "Input-guarded hotkeys active across the studio",
      tabs: "Switch 3D Camera Presets (1-4)",
      toggleBreach: "Toggle Lateral Breach Simulation",
      toggleCutaway: "Toggle Architectural Bulkhead Cutaway",
      toggleLighting: "Toggle Daylight / Audit Dusk Lighting",
      resetCamera: "Reset 3D Citadel Camera",
      toggleTour: "Toggle 4-Stop Guided Camera Tour",
      toggleSound: "Toggle Procedural Citadel Audio Foley",
      toggleLang: "Switch Language (EN / VI)",
      openHelp: "Toggle Shortcut Overlay",
      closeHelp: "Close Active Dialog",
      closeBtn: "Close",
    },
    footer: {
      specLine:
        "Aegis Zero-Trust IAM | .NET 10 Policy Engine + React 19 / WebGL2 Citadel Twin | SPIFFE mTLS + Zanzibar ReBAC",
      keyboardHint: "Shortcuts (?)",
    },
  },
  vi: {
    brandTitle: "Aegis Zero-Trust IAM",
    brandSubtitle: "Pháo đài SPIFFE mTLS & Đồ thị Quyền Zanzibar ReBAC",
    vaultBadge: "PHÁO ĐÀI v11",
    twinModeBadge: "BẢN SAO XÁC ĐỊNH",
    tabs: {
      graph3d: "Pháo đài 3D",
      rebac: "Zanzibar ReBAC",
      precedence: "Ưu tiên & SVID",
      breach: "Bán kính & FIDO2",
      policyExport: "Xuất Rego / PDF",
    },
    kpis: {
      blastReduction: "Giảm bán kính",
      assetsReachedShort: "Tài sản lộ",
      crownJewelsSafe: "Kho lõi an toàn",
      svidTtl: "Vòng đời SVID",
      passkeyScore: "Điểm FIDO2",
      avoidedLoss: "Tránh thiệt hại",
      containmentTime: "Thời gian cô lập",
    },
    scene: {
      injectStolenCred: "Tiêm Khóa Bị Lộ",
      clearBreach: "Khôi phục mTLS",
      breachActive: "ĐANG TẤN CÔNG NGANG",
      steadyMtls: "LƯỚI SPIFFE mTLS SẠCH",
      compromisedIdentity: "Danh tính bị xâm nhập",
      architectureMode: "Kiến trúc Bảo mật",
      authFactor: "Yếu tố Xác thực",
      svidRotationTtl: "Chu kỳ Xoay SVID",
      modeZeroTrust: "Zero-Trust (SPIFFE + ReBAC)",
      modePartialRbac: "RBAC Một phần (Không ReBAC)",
      modeFlatVpn: "VPN Phẳng (Di sản)",
      modeZeroTrustShort: "Zero-Trust",
      modePartialShort: "RBAC 1 phần",
      modeFlatShort: "VPN Phẳng",
      cameraGraph: "Toàn cảnh",
      cameraBreachRing: "Vòng chặn",
      cameraCrownVault: "Kho HSM",
      cameraTopDown: "Đồ thị trên",
      lightDaylight: "Ban ngày",
      lightDusk: "Kiểm toán tối",
      cutawayBtn: "Mặt cắt",
      resetView: "Đặt lại",
      zoomIn: "Phóng to",
      zoomOut: "Thu nhỏ",
      ctrlWheelHint: "Kéo 360° · Pan · Ctrl+Cuộn",
      clickNodeHint: "Nhấn khối 3D để mô phỏng xâm nhập hoặc kiểm định ReBAC",
      selectedNodeTitle: "Khối đang chọn",
      simulateFromNode: "Tấn công từ nút",
      inspectInWorkbench: "Bàn kiểm định",
      docsLauncher: "Tài Liệu",
      legendEdge: "Biên",
      legendGateway: "Cổng PEP",
      legendService: "Dịch vụ",
      legendVault: "Kho lõi",
      legendHsm: "HSM Gốc",
      legendBlocked: "Vách chặn",
      blockedEventsTitle: "Điểm chặn Chính sách",
      noBlockedFlatVpn:
        "VPN Phẳng đang bật: 0 điểm chặn. Tấn công ngang xâm nhập đủ 22 tài sản và 11 kho lõi.",
      webglFallbackTitle: "Sơ đồ Pháo đài (Dự phòng SVG)",
      webglFallbackSub: "WebGL không khả dụng; hiển thị sơ đồ đồng tâm xác định.",
      directorLabel: "KỊCH BẢN TRỰC TIẾP",
      phaseSvidIssue: "01 Cấp SVID Con Thoi",
      phaseMtlsVerify: "02 Cổng Laser mTLS",
      phaseRogueTrap: "03 Thả Lồng Cách Ly",
      phaseCitadelLock: "04 Xoay Khóa & Niêm",
      autoCycleOn: "Tự Động: BẬT",
      autoCycleOff: "Tự Động: TẮT",
      tourBtn: "Tham Quan",
      tourStopBtn: "Dừng Tour",
      tourStop01: "01 Tháp Laser Lục Giác & Cổng Quang SVID",
      tourStop02: "02 Kho SPIFFE CA & Tuyến Con Thoi mTLS",
      tourStop03: "03 Lồng Cách Ly Từ Tính Hạ Thả Tự Động",
      tourStop04: "04 Toàn Cảnh Pháo Đài & Niêm Xoay Khóa",
      soundOff: "Âm Thanh: TẮT",
      soundOn: "Âm Thanh: BẬT",
    },
    rebac: {
      title: "Bộ đánh giá Google Zanzibar / OpenFGA ReBAC",
      subtitle:
        "Duyệt đồ thị quyền xác định (trực tiếp -> userset -> suy diễn -> TTU) có điều kiện mTLS và chống vòng lặp.",
      subjectLabel: "Chủ thể",
      relationLabel: "Quan hệ",
      objectLabel: "Đối tượng",
      mtlsVerified: "Đã xác thực mTLS",
      passkeyAal3: "Passkey FIDO2 AAL3",
      svidTtlLabel: "TTL SVID (phút)",
      evaluateBtn: "Kiểm tra Check()",
      presetCycleTest: "Thử Chống Lặp",
      presetContractorDeny: "Nhà thầu -> HSM",
      presetBobTransitive: "Bob -> Ledger DB",
      presetAliceHsm: "Alice -> HSM Gốc",
      addTupleTitle: "Thêm Quan hệ Tùy chỉnh",
      addTupleBtn: "Thêm Bộ",
      resetTuplesBtn: "Mặc định",
      decisionAllowed: "CHO PHÉP",
      decisionDenied: "TỪ CHỐI",
      proofTraceTitle: "Chuỗi Bằng chứng Suy diễn",
      activeTuplesTitle: "Kho Quan hệ Zanzibar",
      cycleGuardActive: "ĐÃ NGẮT VÒNG LẶP",
      cycleGuardClean: "PHI CHU TRÌNH",
      visitedNodes: "Nút duyệt",
      evalLatency: "Độ trễ",
    },
    precedence: {
      title: "Ma trận Ưu tiên Từ chối Tường minh & Kiểm định Chuỗi SPIFFE SVID",
      subtitle:
        "Ưu tiên Explicit Deny > Allow > Default Deny và ghim gốc X.509 mTLS đồng bộ 1:1 với .NET 10.",
      presetExplicitDeny: "Ghi đè Explicit Deny",
      presetAllowHsm: "Cho phép HSM AAL3",
      presetStaleTtl: "Chặn TTL quá hạn",
      presetRevokedChain: "Chặn SVID thu hồi",
      policyResultTitle: "Phán quyết Ưu tiên Chính sách",
      svidChainTitle: "Kiểm định Chuỗi Chứng chỉ mTLS",
      blastRiskScoreLabel: "Điểm Rủi ro Đồ thị",
    },
    breach: {
      title: "Phân tích Bán kính Tấn công & Cửa sổ Phơi bày SVID",
      subtitle:
        "So sánh VPN Phẳng (khóa 90 ngày) với Zero-Trust SPIFFE mTLS + Zanzibar ReBAC (SVID 15 phút).",
      blastChartTitle: "Bán kính Xâm nhập: VPN Phẳng vs Zero-Trust",
      svidChartTitle: "Cửa sổ Phơi bày SVID (15p vs 60p vs 24g vs 90n)",
      flatVpnLabel: "VPN Phẳng",
      zeroTrustLabel: "Zero-Trust",
      assetsReached: "Tài sản Hạ tầng",
      crownJewelsReached: "Kho Dữ liệu Lõi",
      phishingTableTitle: "Ma trận Chống Lừa đảo NIST SP 800-63B",
      colMethod: "Phương thức",
      colNist: "Cấp NIST",
      colPhishing: "Chống Phish",
      colAitm: "Chống AiTM",
      colOriginBound: "Ràng buộc TLS",
      yesOrigin: "RÀNG BUỘC TLS",
      noOrigin: "DỄ LỪA ĐẢO",
      attackTraceTitle: "Đường xâm nhập",
      blockedGatesTitle: "Cổng đã chặn",
    },
    exportTab: {
      title: "Trình xuất Chính sách & Hồ sơ Kiểm toán A4",
      subtitle:
        "Mã thực thi OPA Rego v1, OpenFGA 1.1 DSL, SPIFFE Trust Bundle JSON và bản in kiểm toán A4 PDF.",
      trustDomainLabel: "Miền Tin cậy SPIFFE",
      maxSvidTtlLabel: "Trần TTL X.509 SVID",
      requireFido2Label: "Bắt buộc FIDO2 AAL3 cho Kho lõi",
      enforceMtlsLabel: "Bắt buộc SPIFFE mTLS nội bộ",
      copyBtn: "Sao chép",
      copiedBtn: "Đã chép",
      downloadBtn: "Tải xuống",
      printAuditPdf: "In Hồ sơ A4 PDF",
      tabOpenFga: "OpenFGA 1.1 DSL",
      tabRego: "OPA Rego v1",
      tabSpiffe: "SPIFFE Bundle JSON",
    },
    shortcuts: {
      title: "Phím tắt Bàn điều khiển",
      subtitle: "Tự động bỏ qua khi đang nhập liệu",
      tabs: "Đổi góc nhìn Camera 3D (1-4)",
      toggleBreach: "Bật / Tắt Mô phỏng Xâm nhập",
      toggleCutaway: "Bật / Tắt Mặt cắt Vách chặn",
      toggleLighting: "Đổi Ánh sáng Ban ngày / Kiểm toán tối",
      resetCamera: "Đặt lại Camera 3D",
      toggleTour: "Bật / Tắt Tham Quan Camera 4 Điểm",
      toggleSound: "Bật / Tắt Âm Thanh Pháo Đài",
      toggleLang: "Đổi Ngôn ngữ (EN / VI)",
      openHelp: "Mở / Đóng Phím tắt",
      closeHelp: "Đóng Hộp thoại",
      closeBtn: "Đóng",
    },
    footer: {
      specLine:
        "Aegis Zero-Trust IAM | .NET 10 Policy Engine + React 19 / WebGL2 | SPIFFE mTLS + Zanzibar ReBAC",
      keyboardHint: "Phím tắt (?)",
    },
  },
};
