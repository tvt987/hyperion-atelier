import type { Lang } from '../engine/types';

export interface Dictionary {
  brandTitle: string;
  brandSubtitle: string;
  badgeScheme: string;
  badgeLive: string;
  docsLauncherLabel: string;
  tabs: {
    hub3d: string;
    pipeline: string;
    netting: string;
    isoXml: string;
  };
  kpi: {
    e2eLatency: string;
    targetSlaSub: string;
    liquiditySaved: string;
    nettingSub: string;
    amlQuarantine: string;
    amlSub: string;
    settledVolume: string;
    volumeSub: string;
  };
  hub3d: {
    viewportTitle: string;
    viewportCaption: string;
    cameraLabel: string;
    camNetwork: string;
    camAmlRing: string;
    camTipsHub: string;
    scenarioLabel: string;
    scenNormal: string;
    scenLayering: string;
    scenSmurfing: string;
    scenSanctions: string;
    quarantineToggleOn: string;
    quarantineToggleOff: string;
    legendTips: string;
    legendSettled: string;
    legendQuarantined: string;
    legendShell: string;
    amlPanelTitle: string;
    amlRiskScore: string;
    amlTier: string;
    sanctionsHits: string;
    layeringCycles: string;
    smurfingBursts: string;
    quarantinedTxCount: string;
    noThreats: string;
    txLedgerTitle: string;
    colTxId: string;
    colRoute: string;
    colParties: string;
    colAmount: string;
    colDisposition: string;
    statusSettled: string;
    statusQuarantined: string;
    statusFlagged: string;
    svgFallbackNote: string;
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
    toggleTour: string;
    toggleSound: string;
    toggleLang: string;
    toggleHelp: string;
    closeHint: string;
  };
  stageHud: {
    modeGross: string;
    modeNetting: string;
    modeAml: string;
    btnNightAudit: string;
    btnDaylight: string;
    btnCutaway: string;
    btnDeepWorkbench: string;
    btnTour: string;
    btnTourActivePrefix: string;
    btnSoundOff: string;
    btnSoundOn: string;
    statusDaylight: string;
    statusNight: string;
    camPromenade: string;
    camEcbCore: string;
    camNetting: string;
    camAmlCage: string;
    scrollHint: string;
  };
  director: {
    barLabel: string;
    phase1: string;
    phase2: string;
    phase3: string;
    phase4: string;
    autoOn: string;
    autoOff: string;
    caption1: string;
    caption2: string;
    caption3: string;
    caption4: string;
  };
  console: {
    title: string;
    subtitle: string;
    corridorLabel: string;
    northWing: string;
    southWing: string;
    originTag: string;
    benefTag: string;
    triggersLabel: string;
    trigDispatch: string;
    trigNetting: string;
    trigAm02: string;
    trigTm01: string;
    trigRr04: string;
    receiptLabel: string;
    openWorkbenchCta: string;
    workbenchTeaserTitle: string;
    workbenchTeaserSub: string;
  };
  pipeline: {
    title: string;
    subtitle: string;
    debtorBank: string;
    debtorName: string;
    debtorIban: string;
    creditorBank: string;
    creditorName: string;
    creditorIban: string;
    amountEur: string;
    networkLoad: string;
    remittance: string;
    enforceLimit: string;
    btnClear: string;
    btnGenValid: string;
    btnCorruptIban: string;
    btnSanctionsTest: string;
    btnOverLimit: string;
    ibanCheckTitle: string;
    mod97Label: string;
    validTag: string;
    invalidTag: string;
    waterfallTitle: string;
    waterfallSubtitle: string;
    slaTargetLabel: string;
    epcLimitLabel: string;
    receiptTitle: string;
    pacs002Status: string;
    reasonCode: string;
    totalLatency: string;
    amlInline: string;
    stageOriginator: string;
    stageIsoParse: string;
    stageSanctions: string;
    stageTips: string;
    stageBeneficiary: string;
  };
  netting: {
    title: string;
    subtitle: string;
    batchLabel: string;
    batchFrankfurt: string;
    batchEurozone: string;
    batchGridlock: string;
    chartTitle: string;
    chartSubtitle: string;
    grossBar: string;
    bilateralBar: string;
    multilateralBar: string;
    zeroSumBadge: string;
    zeroSumVerified: string;
    savedLabel: string;
    tableTitle: string;
    colBank: string;
    colCountry: string;
    colGrossOut: string;
    colGrossIn: string;
    colMultiNet: string;
    colLiqFreed: string;
    colRole: string;
    rolePayer: string;
    roleReceiver: string;
    roleBalanced: string;
    loopsTitle: string;
    loopsSubtitle: string;
    eliminatedFlow: string;
  };
  isoXml: {
    title: string;
    subtitle: string;
    schemaPacs: string;
    schemaCamt: string;
    metaMsgId: string;
    metaSchema: string;
    metaTxCount: string;
    metaCtrlSum: string;
    metaOpening: string;
    metaClosing: string;
    metaSha256: string;
    btnCopy: string;
    btnCopied: string;
    btnDownload: string;
    includeCurrentPayment: string;
    complianceChecksTitle: string;
    checkInst: string;
    checkSlev: string;
    checkMod97: string;
    checkUtf8: string;
  };
  footer: string;
}

export const TRANSLATIONS: Readonly<Record<Lang, Dictionary>> = {
  en: {
    brandTitle: 'Ledger SEPA ISO v3.0',
    brandSubtitle: 'Frankfurt Eurosystem SCT Inst (<10s) Clearing, 3D AML Screening & TARGET2/TIPS Liquidity Netting',
    badgeScheme: 'EPC SCT INST 2025 / ISO 20022',
    badgeLive: 'TIPS RTGS ENGINE READY',
    docsLauncherLabel: 'Docs & Tech',
    tabs: {
      hub3d: '01 3D Clearing & AML Graph',
      pipeline: '02 SCT Inst <10s Pipeline',
      netting: '03 Liquidity Netting Solver',
      isoXml: '04 ISO 20022 XML Export'
    },
    kpi: {
      e2eLatency: 'E2E Clearing Latency',
      targetSlaSub: 'Target < 1.8s | EPC Hard < 10.0s',
      liquiditySaved: 'Multilateral Netting Saved',
      nettingSub: 'TARGET2 / TIPS Gross Relief',
      amlQuarantine: 'AML Graph Quarantine',
      amlSub: 'OFAC / EU CFSP + Shell Cycles',
      settledVolume: 'Active Corridor Volume',
      volumeSub: '10 Tier-1 Eurozone Banks'
    },
    hub3d: {
      viewportTitle: 'Frankfurt Eurozone 3D Interbank Clearing & AML Topology',
      viewportCaption: 'Drag to orbit, scroll to zoom. Tier-1 Euro banks settle atomically via the central ECB TIPS core while shell layering cycles are isolated in real time.',
      cameraLabel: 'Camera Preset',
      camNetwork: 'NETWORK',
      camAmlRing: 'AML RING',
      camTipsHub: 'TIPS HUB',
      scenarioLabel: 'Clearing Scenario',
      scenNormal: 'Normal Euro Clearing',
      scenLayering: 'Inject 4-Hop AML Ring',
      scenSmurfing: 'Inject Smurfing (<10k)',
      scenSanctions: 'OFAC / EU Fuzzy Hit',
      quarantineToggleOn: 'Auto-Quarantine: ENGAGED',
      quarantineToggleOff: 'Auto-Quarantine: MONITOR',
      legendTips: 'ECB TIPS RTGS Core',
      legendSettled: 'Settled ACSC Flow',
      legendQuarantined: 'Quarantined AML Arc',
      legendShell: 'Offshore Shell Node',
      amlPanelTitle: 'Real-Time AML & Sanctions Graph Telemetry',
      amlRiskScore: 'Composite Risk Score',
      amlTier: 'Disposition Tier',
      sanctionsHits: 'OFAC / EU Fuzzy Hits',
      layeringCycles: 'Shell Layering Rings',
      smurfingBursts: 'Smurfing Bursts (<10k)',
      quarantinedTxCount: 'Quarantined Transfers',
      noThreats: 'No sanctions matches, shell-account cycles, or sub-threshold smurfing anomalies detected in current clearing window.',
      txLedgerTitle: 'Live SEPA Instant Settlement Feed (pacs.008 -> pacs.002)',
      colTxId: 'Tx ID',
      colRoute: 'BIC Corridor',
      colParties: 'Originator -> Beneficiary',
      colAmount: 'Amount (EUR)',
      colDisposition: 'Disposition',
      statusSettled: 'ACSC SETTLED',
      statusQuarantined: 'RJCT RR04 QUARANTINED',
      statusFlagged: 'AML ALERT',
      svgFallbackNote: 'Architectural 2D Vector Topology (WebGL fallback active)',
      btnPause: 'Pause 3D',
      btnPlay: 'Play 3D',
      btnResetCam: 'Reset Cam'
    },
    shortcuts: {
      buttonLabel: 'Shortcuts',
      title: 'Studio Keyboard Shortcuts',
      tabs: 'Switch workbench tabs',
      playPause: 'Play / Pause 3D simulation',
      resetCam: 'Reset 3D camera smoothly',
      toggleTour: 'Start / Stop 4-stop Guided Tour',
      toggleSound: 'Toggle procedural ECB clearing foley',
      toggleLang: 'Toggle EN / VI language',
      toggleHelp: 'Toggle shortcut legend',
      closeHint: 'Press Esc to close'
    },
    stageHud: {
      modeGross: 'Gross Clearing',
      modeNetting: 'Multilateral Netting',
      modeAml: 'AML Quarantine',
      btnNightAudit: 'Night Audit',
      btnDaylight: 'Daylight D65',
      btnCutaway: 'Section Cutaway',
      btnDeepWorkbench: 'Deep Workbench',
      btnTour: 'Tour',
      btnTourActivePrefix: 'Tour',
      btnSoundOff: 'Sound: OFF',
      btnSoundOn: 'Sound: ON',
      statusDaylight: 'DAYLIGHT D65',
      statusNight: 'NIGHT 21:00',
      camPromenade: 'Promenade',
      camEcbCore: 'ECB Core',
      camNetting: 'Netting Spine',
      camAmlCage: 'AML Cage',
      scrollHint: 'Drag: Orbit | Ctrl+Scroll: Zoom'
    },
    director: {
      barLabel: 'Living Clearing Choreography',
      phase1: '01 Rail-Shuttle Ingest',
      phase2: '02 Netting Press',
      phase3: '03 AML Prism Scan',
      phase4: '04 TARGET2 Finality',
      autoOn: 'Auto: ON',
      autoOff: 'Auto: OFF',
      caption1: 'Brass & porcelain Euro Rail-Shuttles ingesting ISO 20022 pacs.008 transfers',
      caption2: 'Mechanical Netting Press compressing bilateral flows -76.3% to zero-sum net',
      caption3: 'Optical AML Prism flaring amber/crimson interlock beams on RR04 anomaly',
      caption4: 'TARGET2/TIPS Emerald Finality Seal Crown locking irrevocable ACSC settlement'
    },
    console: {
      title: 'SEPA Instant Corridor Desk',
      subtitle: 'Click any 3D pavilion or bank chip to route pacs.008 transfers across the 2x5 Euro-Corridor.',
      corridorLabel: '2x5 Euro-Corridor Bank Pavilions',
      northWing: 'North Wing (DE · FR · NL · ES · IT)',
      southWing: 'South Wing (BE · AT · IE · PT · FI)',
      originTag: 'DBTR',
      benefTag: 'CDTR',
      triggersLabel: 'Rulebook & Netting Stress Triggers',
      trigDispatch: 'Dispatch pacs.008 (<1.8s)',
      trigNetting: 'Run Netting (-76.3%)',
      trigAm02: 'Over-Limit EUR 100,001 (AM02)',
      trigTm01: 'SLA Timeout >10s (TM01)',
      trigRr04: '4-Hop AML Ring (RR04)',
      receiptLabel: 'Live pacs.002 Clearing Telemetry',
      openWorkbenchCta: 'Expand 4-Engine Deep Workbench',
      workbenchTeaserTitle: 'ISO 20022 Clearing, Multilateral Netting & AML Deep Workbench',
      workbenchTeaserSub: 'Inspect Mod-97 IBAN verification, -76.3% TARGET2/TIPS netting positions, 4-hop RR04 AML cycles, and pacs.008/camt.053 XML.'
    },
    pipeline: {
      title: 'SCT Inst (<10s) Clearing Pipeline & ISO 13616 IBAN Mod-97 Verifier',
      subtitle: 'Validate Eurozone IBAN Mod-97 checksums, ISO 9362 BICs, EPC 100k EUR ceilings, and inline OFAC/EU screening across the 5-stage TIPS latency waterfall.',
      debtorBank: 'Originating Bank (Debtor Agent)',
      debtorName: 'Originator Entity Name',
      debtorIban: 'Debtor IBAN (ISO 13616)',
      creditorBank: 'Beneficiary Bank (Creditor Agent)',
      creditorName: 'Beneficiary Entity Name',
      creditorIban: 'Creditor IBAN (ISO 13616)',
      amountEur: 'Settlement Amount (EUR)',
      networkLoad: 'TIPS Network Load Multiplier',
      remittance: 'Unstructured Remittance Info',
      enforceLimit: 'Enforce EPC EUR 100,000 SCT Inst Limit',
      btnClear: 'Execute SCT Inst Clearing',
      btnGenValid: 'Generate Valid Mod-97 IBANs',
      btnCorruptIban: 'Corrupt Check Digit (AC01)',
      btnSanctionsTest: 'Inject OFAC Fuzzy Name (RR04)',
      btnOverLimit: 'Exceed 100k Ceiling (AM02)',
      ibanCheckTitle: 'ISO 13616 IBAN Mod-97 & ISO 9362 BIC Diagnostics',
      mod97Label: 'Mod-97 Remainder',
      validTag: 'VALID (MOD 97 = 1)',
      invalidTag: 'INVALID (AC01)',
      waterfallTitle: 'End-to-End Clearing Latency Waterfall (ms)',
      waterfallSubtitle: 'Stage-by-stage timing from Originator PSP through TIPS RTGS to Beneficiary pacs.002 confirmation',
      slaTargetLabel: 'Target SLA: 1,800 ms',
      epcLimitLabel: 'EPC Max: 10,000 ms',
      receiptTitle: 'ISO 20022 pacs.002.001.10 Clearing Receipt',
      pacs002Status: 'Group / Tx Status',
      reasonCode: 'ISO Reason Code',
      totalLatency: 'Total E2E Latency',
      amlInline: 'Inline AML Risk',
      stageOriginator: 'Originator PSP (Mod-97)',
      stageIsoParse: 'ISO pacs.008 Parse',
      stageSanctions: 'OFAC / EU Sanctions',
      stageTips: 'ECB TIPS RTGS Core',
      stageBeneficiary: 'Beneficiary pacs.002'
    },
    netting: {
      title: 'TARGET2 / TIPS Multilateral Liquidity Netting Solver',
      subtitle: 'Compare gross RTGS funding against bilateral offsets and central multilateral clearing with algebraic zero-sum conservation.',
      batchLabel: 'Interbank Clearing Batch',
      batchFrankfurt: 'Frankfurt Morning Peak',
      batchEurozone: 'Cross-Border Eurozone Rush',
      batchGridlock: 'Circular Gridlock Resolution',
      chartTitle: 'Gross vs Bilateral vs Multilateral Liquidity Requirement (EUR M)',
      chartSubtitle: 'Central counterparty multilateral netting slashes intraday reserve capital by 62% to 78%+',
      grossBar: 'Gross RTGS Funding',
      bilateralBar: 'Bilateral Net Funding',
      multilateralBar: 'Multilateral TIPS Net',
      zeroSumBadge: 'Zero-Sum Conservation Invariant',
      zeroSumVerified: 'VERIFIED (Sum Ni = EUR 0.00)',
      savedLabel: 'Intraday Liquidity Freed',
      tableTitle: 'Per-Bank TARGET2 / TIPS Settlement Positions',
      colBank: 'Eurosystem Participant',
      colCountry: 'CC',
      colGrossOut: 'Gross Outflow',
      colGrossIn: 'Gross Inflow',
      colMultiNet: 'Multilateral Net',
      colLiqFreed: 'Liquidity Freed',
      colRole: 'Role',
      rolePayer: 'NET PAYER',
      roleReceiver: 'NET RECEIVER',
      roleBalanced: 'BALANCED',
      loopsTitle: 'Eliminated Interbank Offsetting Cycles',
      loopsSubtitle: 'Bilateral pairs and triangular clearing loops cancelled prior to RTGS reserve drawdown',
      eliminatedFlow: 'Offset Eliminated'
    },
    isoXml: {
      title: 'ISO 20022 Standards-Compliant XML Exporter',
      subtitle: 'Generate strictly escaped, schema-aligned pacs.008.001.08 credit transfers and camt.053.001.08 bank-to-customer statements.',
      schemaPacs: 'pacs.008.001.08 (FI Credit Transfer)',
      schemaCamt: 'camt.053.001.08 (Account Statement)',
      metaMsgId: 'Message / Statement ID',
      metaSchema: 'ISO 20022 Namespace',
      metaTxCount: 'Transaction Count',
      metaCtrlSum: 'Control Sum (EUR)',
      metaOpening: 'Opening Booked (OPBD)',
      metaClosing: 'Closing Booked (CLBD)',
      metaSha256: 'Payload Digest',
      btnCopy: 'Copy XML',
      btnCopied: 'Copied to Clipboard',
      btnDownload: 'Download .xml',
      includeCurrentPayment: 'Include Active Pipeline Payment',
      complianceChecksTitle: 'EPC SCT Inst Rulebook Compliance Verification',
      checkInst: 'LclInstrm/Cd = INST & SvcLvl/Cd = SEPA',
      checkSlev: 'Charge Bearer = SLEV & Settlement = CLRG/TGT',
      checkMod97: 'All IBANs verified ISO 13616 Mod-97 = 1',
      checkUtf8: 'Strict UTF-8 XML entity escaping & control sum parity'
    },
    footer: 'Ledger SEPA ISO v3.0 — .NET 10 Minimal API + React 19 + Three.js Digital Twin | Frankfurt Euro Ivory Daylight'
  },
  vi: {
    brandTitle: 'Ledger SEPA ISO v3.0',
    brandSubtitle: 'Thanh toán tức thời SEPA Inst (<10s), Sàng lọc Đồ thị AML 3D & Bù trừ Thanh khoản Đa phương TARGET2/TIPS',
    badgeScheme: 'CHUẨN EPC SCT INST 2025 / ISO 20022',
    badgeLive: 'LÕI TIPS RTGS SẴN SÀNG',
    docsLauncherLabel: 'Tài Liệu Dự Án',
    tabs: {
      hub3d: '01 Đồ thị Bù trừ & AML 3D',
      pipeline: '02 Luồng SCT Inst <10s',
      netting: '03 Bộ giải Bù trừ Thanh khoản',
      isoXml: '04 Xuất XML ISO 20022'
    },
    kpi: {
      e2eLatency: 'Độ trễ Thanh toán E2E',
      targetSlaSub: 'Mục tiêu < 1.8s | Giới hạn EPC < 10.0s',
      liquiditySaved: 'Tiết kiệm Thanh khoản Đa phương',
      nettingSub: 'Giảm vốn dự trữ TARGET2 / TIPS',
      amlQuarantine: 'Cách ly Đồ thị AML',
      amlSub: 'OFAC / EU CFSP + Vòng vỏ bọc',
      settledVolume: 'Khối lượng Hành lang Hiện hành',
      volumeSub: '10 Ngân hàng Cấp 1 Eurozone'
    },
    hub3d: {
      viewportTitle: 'Tọa độ Thanh toán Liên ngân hàng 3D Frankfurt & Phát hiện Vòng AML',
      viewportCaption: 'Kéo chuột để xoay, cuộn để thu phóng. 10 ngân hàng Euro cấp 1 thanh toán nguyên tử qua lõi ECB TIPS trong khi vòng rửa tiền bị cách ly tức thì.',
      cameraLabel: 'Góc máy 3D',
      camNetwork: 'NETWORK',
      camAmlRing: 'AML RING',
      camTipsHub: 'TIPS HUB',
      scenarioLabel: 'Kịch bản Kiểm thử',
      scenNormal: 'Thanh toán Euro Chuẩn',
      scenLayering: 'Tiêm Vòng Rửa tiền 4 Bước',
      scenSmurfing: 'Tiêm Chia nhỏ (<10k EUR)',
      scenSanctions: 'Trùng Danh sách OFAC / EU',
      quarantineToggleOn: 'Tự động Cách ly: ĐANG BẬT',
      quarantineToggleOff: 'Tự động Cách ly: CHỈ GIÁM SÁT',
      legendTips: 'Lõi ECB TIPS RTGS',
      legendSettled: 'Luồng Đã quyết toán ACSC',
      legendQuarantined: 'Tuyến AML Bị cách ly',
      legendShell: 'Tài khoản Vỏ bọc Ngoại khơi',
      amlPanelTitle: 'Giám sát Đồ thị AML & Cấm vận Thời gian thực',
      amlRiskScore: 'Điểm Rủi ro Tổng hợp',
      amlTier: 'Mức Xử lý Compliance',
      sanctionsHits: 'Trùng khớp Mờ OFAC / EU',
      layeringCycles: 'Vòng Xoay Tài khoản Vỏ bọc',
      smurfingBursts: 'Cụm Chia nhỏ (<10k EUR)',
      quarantinedTxCount: 'Giao dịch Bị cách ly',
      noThreats: 'Không phát hiện trùng khớp cấm vận, vòng xoay vỏ bọc hoặc hành vi chia nhỏ giao dịch dưới ngưỡng trong cửa sổ hiện tại.',
      txLedgerTitle: 'Bảng Giao dịch SEPA Tức thời (pacs.008 -> pacs.002)',
      colTxId: 'Mã GD',
      colRoute: 'Tuyến BIC',
      colParties: 'Bên gửi -> Bên nhận',
      colAmount: 'Số tiền (EUR)',
      colDisposition: 'Trạng thái',
      statusSettled: 'ACSC ĐÃ QUYẾT TOÁN',
      statusQuarantined: 'RJCT RR04 CÁCH LY',
      statusFlagged: 'CẢNH BÁO AML',
      svgFallbackNote: 'Sơ đồ Vector Kiến trúc 2D (chế độ dự phòng WebGL)',
      btnPause: 'Tạm dừng 3D',
      btnPlay: 'Chạy 3D',
      btnResetCam: 'Đặt lại góc'
    },
    shortcuts: {
      buttonLabel: 'Phím tắt',
      title: 'Phím tắt Studio',
      tabs: 'Chuyển đổi 4 thẻ phân hệ',
      playPause: 'Chạy / Tạm dừng mô phỏng 3D',
      resetCam: 'Đặt lại góc máy 3D mượt',
      toggleTour: 'Bật / Tắt Tour 4 điểm nhìn 3D',
      toggleSound: 'Bật / Tắt âm thanh phòng thanh toán ECB',
      toggleLang: 'Chuyển đổi ngôn ngữ EN / VI',
      toggleHelp: 'Bật / Tắt bảng phím tắt',
      closeHint: 'Nhấn Esc để đóng'
    },
    stageHud: {
      modeGross: 'Thanh toán Gộp',
      modeNetting: 'Bù trừ Đa phương',
      modeAml: 'Cách ly AML',
      btnNightAudit: 'Kiểm toán Đêm',
      btnDaylight: 'Ánh sáng Ngày',
      btnCutaway: 'Mặt cắt Lõi',
      btnDeepWorkbench: 'Bàn Phân tích',
      btnTour: 'Tour',
      btnTourActivePrefix: 'Tour',
      btnSoundOff: 'Âm Thanh: TẮT',
      btnSoundOn: 'Âm Thanh: BẬT',
      statusDaylight: 'BAN NGÀY D65',
      statusNight: 'BAN ĐÊM 21:00',
      camPromenade: 'Đại lộ Euro',
      camEcbCore: 'Lõi ECB',
      camNetting: 'Trục Bù trừ',
      camAmlCage: 'Buồng AML',
      scrollHint: 'Kéo: Xoay | Ctrl+Cuộn: Thu phóng'
    },
    director: {
      barLabel: 'Kịch bản Vận hành Trực tiếp',
      phase1: '01 Tàu Ray ISO 20022',
      phase2: '02 Máy Ép Bù Trừ',
      phase3: '03 Lăng Kính Quét AML',
      phase4: '04 Niêm Phong TARGET2',
      autoOn: 'Tự động: BẬT',
      autoOff: 'Tự động: TẮT',
      caption1: 'Tàu ray đồng-sứ Euro tiếp nhận lệnh ISO 20022 pacs.008 tức thời',
      caption2: 'Máy ép bù trừ cơ khí nén -76.3% thanh khoản gộp về cân bằng tổng 0',
      caption3: 'Lăng kính quang học AML phát chùm tia khóa hổ phách-đỏ chặn lệnh RR04',
      caption4: 'Vương miện niêm phong TARGET2/TIPS chốt quyết toán tức thì ACSC'
    },
    console: {
      title: 'Bàn Điều phối SEPA Tức thời',
      subtitle: 'Nhấp tòa nhà 3D hoặc mã ngân hàng để định tuyến điện pacs.008 trên hành lang 2x5 Euro.',
      corridorLabel: 'Hành lang 2x5 Ngân hàng Thanh toán',
      northWing: 'Cánh Bắc (DE · FR · NL · ES · IT)',
      southWing: 'Cánh Nam (BE · AT · IE · PT · FI)',
      originTag: 'GỬI',
      benefTag: 'NHẬN',
      triggersLabel: 'Kịch bản Quy tắc & Bù trừ',
      trigDispatch: 'Phát lệnh pacs.008 (<1.8s)',
      trigNetting: 'Chạy Bù trừ (-76.3%)',
      trigAm02: 'Vượt trần 100.001 EUR (AM02)',
      trigTm01: 'Quá hạn SLA >10s (TM01)',
      trigRr04: 'Vòng Rửa tiền 4 Bước (RR04)',
      receiptLabel: 'Biên lai Quyết toán pacs.002',
      openWorkbenchCta: 'Mở Bàn Phân tích Chuyên sâu (4 Phân hệ)',
      workbenchTeaserTitle: 'Bàn Phân tích Chuyên sâu ISO 20022, Bù trừ Đa phương & AML',
      workbenchTeaserSub: 'Kiểm định IBAN Mod-97, vị thế bù trừ ròng TARGET2/TIPS -76.3%, vòng xoay vỏ bọc RR04 và xuất bản tin XML pacs.008/camt.053.'
    },
    pipeline: {
      title: 'Luồng Thanh toán SCT Inst (<10s) & Kiểm định IBAN Mod-97 ISO 13616',
      subtitle: 'Kiểm tra mã kiểm soát IBAN Mod-97 Eurozone, mã BIC ISO 9362, hạn mức 100.000 EUR và sàng lọc OFAC/EU trên biểu đồ thác độ trễ 5 giai đoạn.',
      debtorBank: 'Ngân hàng Khởi tạo (Debtor Agent)',
      debtorName: 'Tên Đơn vị Chuyển tiền',
      debtorIban: 'Số IBAN Bên chuyển (ISO 13616)',
      creditorBank: 'Ngân hàng Thụ hưởng (Creditor Agent)',
      creditorName: 'Tên Đơn vị Thụ hưởng',
      creditorIban: 'Số IBAN Bên nhận (ISO 13616)',
      amountEur: 'Giá trị Thanh toán (EUR)',
      networkLoad: 'Hệ số Tải mạng TIPS',
      remittance: 'Nội dung Chuyển khoản',
      enforceLimit: 'Áp dụng Trần EPC 100.000 EUR SCT Inst',
      btnClear: 'Thực thi Thanh toán SCT Inst',
      btnGenValid: 'Sinh Cặp IBAN Mod-97 Hợp lệ',
      btnCorruptIban: 'Làm hỏng Checksum IBAN (AC01)',
      btnSanctionsTest: 'Tiêm Tên Cấm vận Mờ (RR04)',
      btnOverLimit: 'Vượt Trần 100k EUR (AM02)',
      ibanCheckTitle: 'Chẩn đoán IBAN Mod-97 ISO 13616 & BIC ISO 9362',
      mod97Label: 'Số dư Mod-97',
      validTag: 'HỢP LỆ (MOD 97 = 1)',
      invalidTag: 'KHÔNG HỢP LỆ (AC01)',
      waterfallTitle: 'Thác Độ trễ Thanh toán Đầu-Cuối (ms)',
      waterfallSubtitle: 'Thời gian từng chặng từ PSP Khởi tạo qua TIPS RTGS đến xác nhận pacs.002 Bên nhận',
      slaTargetLabel: 'Mục tiêu SLA: 1.800 ms',
      epcLimitLabel: 'Giới hạn EPC: 10.000 ms',
      receiptTitle: 'Biên lai Quyết toán ISO 20022 pacs.002.001.10',
      pacs002Status: 'Trạng thái Quyết toán',
      reasonCode: 'Mã Lý do ISO',
      totalLatency: 'Tổng Độ trễ E2E',
      amlInline: 'Rủi ro AML Nội tuyến',
      stageOriginator: 'PSP Khởi tạo (Mod-97)',
      stageIsoParse: 'Phân tích ISO pacs.008',
      stageSanctions: 'Sàng lọc OFAC / EU',
      stageTips: 'Lõi ECB TIPS RTGS',
      stageBeneficiary: 'Bên nhận pacs.002'
    },
    netting: {
      title: 'Bộ giải Bù trừ Thanh khoản Đa phương TARGET2 / TIPS',
      subtitle: 'So sánh vốn quyết toán gộp RTGS với bù trừ song phương và bù trừ đa phương trung tâm kèm chứng minh bảo toàn tổng bằng 0.',
      batchLabel: 'Lô Nghĩa vụ Liên ngân hàng',
      batchFrankfurt: 'Cao điểm Sáng Frankfurt',
      batchEurozone: 'Cao điểm Xuyên biên giới Euro',
      batchGridlock: 'Giải tỏa Tắc nghẽn Vòng tròn',
      chartTitle: 'Yêu cầu Thanh khoản Gộp vs Song phương vs Đa phương (Triệu EUR)',
      chartSubtitle: 'Bù trừ đa phương trung tâm cắt giảm 62% đến 78%+ vốn dự trữ trong ngày',
      grossBar: 'Thanh khoản Gộp RTGS',
      bilateralBar: 'Bù trừ Song phương',
      multilateralBar: 'Bù trừ Đa phương TIPS',
      zeroSumBadge: 'Định lý Bảo toàn Tổng Bằng 0',
      zeroSumVerified: 'ĐÃ XÁC THỰC (Tổng Ni = 0.00 EUR)',
      savedLabel: 'Thanh khoản Giải phóng',
      tableTitle: 'Vị thế Quyết toán TARGET2 / TIPS từng Ngân hàng',
      colBank: 'Thành viên Eurosystem',
      colCountry: 'QG',
      colGrossOut: 'Chi Gộp',
      colGrossIn: 'Thu Gộp',
      colMultiNet: 'Vị thế Ròng',
      colLiqFreed: 'Vốn Giải phóng',
      colRole: 'Vai trò',
      rolePayer: 'CHI RÒNG',
      roleReceiver: 'THU RÒNG',
      roleBalanced: 'CÂN BẰNG',
      loopsTitle: 'Các Chu trình Bù trừ Đã triệt tiêu',
      loopsSubtitle: 'Các cặp song phương và chu trình tam giác được khấu trừ trước khi rút dự trữ RTGS',
      eliminatedFlow: 'Giá trị Triệt tiêu'
    },
    isoXml: {
      title: 'Trình Xuất Bản tin XML Chuẩn ISO 20022',
      subtitle: 'Sinh bản tin chuyển khoản pacs.008.001.08 và sao kê tài khoản camt.053.001.08 đúng lược đồ XSD và mã hóa XML an toàn.',
      schemaPacs: 'pacs.008.001.08 (Chuyển khoản Liên NH)',
      schemaCamt: 'camt.053.001.08 (Sao kê Tài khoản)',
      metaMsgId: 'Mã Bản tin / Sao kê',
      metaSchema: 'Không gian tên ISO 20022',
      metaTxCount: 'Số lượng Giao dịch',
      metaCtrlSum: 'Tổng Kiểm soát (EUR)',
      metaOpening: 'Số dư Đầu kỳ (OPBD)',
      metaClosing: 'Số dư Cuối kỳ (CLBD)',
      metaSha256: 'Mã băm Toàn vẹn',
      btnCopy: 'Sao chép XML',
      btnCopied: 'Đã sao chép',
      btnDownload: 'Tải xuống .xml',
      includeCurrentPayment: 'Kèm Giao dịch Từ Luồng SCT Inst',
      complianceChecksTitle: 'Kiểm tra Tuân thủ Quy tắc EPC SCT Inst',
      checkInst: 'LclInstrm/Cd = INST & SvcLvl/Cd = SEPA',
      checkSlev: 'Chi phí = SLEV & Quyết toán = CLRG/TGT',
      checkMod97: 'Tất cả IBAN đạt chuẩn ISO 13616 Mod-97 = 1',
      checkUtf8: 'Mã hóa ký tự XML UTF-8 chuẩn & khớp Tổng kiểm soát'
    },
    footer: 'Ledger SEPA ISO v3.0 — .NET 10 Minimal API + React 19 + Three.js Digital Twin | Frankfurt Euro Ivory Daylight'
  }
};
