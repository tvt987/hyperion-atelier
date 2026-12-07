import type { Language } from '../engine/types';

export interface Translations {
  brandTitle: string;
  brandSubtitle: string;
  twinModeBadge: string;
  safetyProven: string;
  safetyBreach: string;
  controlTitle: string;
  validatorCountLabel: string;
  networkDelayLabel: string;
  byzantineCoalitionLabel: string;
  partitionSplitLabel: string;
  silentLeaderToggle: string;
  targetLeaderToggle: string;
  presetsTitle: string;
  presetNominal: string;
  presetSilent: string;
  presetCoalition: string;
  presetStress: string;
  btnAdvanceRound: string;
  btnTriggerPacemaker: string;
  btnInjectEquivocation: string;
  btnResetGenesis: string;
  btnOpenDeepLab: string;
  quorumGaugeTitle: string;
  activeStakeCaption: string;
  thresholdCaption: string;
  stageTitle: string;
  camHero: string;
  camLeader: string;
  camMacro: string;
  camTopDown: string;
  lightObsidian: string;
  lightDaylight: string;
  lightMidnight: string;
  btnCutawaySplit: string;
  cutawayActive: string;
  zoomIn: string;
  zoomOut: string;
  zoomHint: string;
  autoOrbitOn: string;
  autoOrbitOff: string;
  legendLeader: string;
  legendHonest: string;
  legendSilent: string;
  legendSlashed: string;
  btnSlashNode: string;
  btnRestoreNode: string;
  kpiLatency: string;
  kpiVotingPower: string;
  kpiComplexity: string;
  kpiEpochView: string;
  workbenchTitle: string;
  workbenchSubtitle: string;
  secPipeline: string;
  secScalingHlc: string;
  secSlashing: string;
  secPartitionExport: string;
  inspectorTitle: string;
  inspectorHint: string;
  fieldValidator: string;
  fieldStatus: string;
  fieldStake: string;
  fieldSlashed: string;
  fieldBlsKey: string;
  fieldLastSig: string;
  threeChainTitle: string;
  qcPhasesTitle: string;
  eventLedgerTitle: string;
  quorumMet: string;
  quorumFailed: string;
  signersLabel: string;
  stakeLabel: string;
  aggSigLabel: string;
  bitmaskLabel: string;
  hlcLabTitle: string;
  hlcSkewLabel: string;
  hlcGuardSafe: string;
  hlcGuardRejected: string;
  attackControlTitle: string;
  attackTypeLabel: string;
  attackEquivocation: string;
  attackSilent: string;
  attackCombined: string;
  fraudProofsTitle: string;
  noFraudProofs: string;
  verifiedConflict: string;
  voteALabel: string;
  voteBLabel: string;
  slashingCurveTitle: string;
  validatorLedgerTitle: string;
  pacemakerSummaryTitle: string;
  pacemakerIdle: string;
  pacemakerRecovered: string;
  pacemakerHalted: string;
  latencyChartTitle: string;
  phaseChartTitle: string;
  intersectionProofTitle: string;
  exporterTitle: string;
  exportGenesisTab: string;
  exportEvidenceTab: string;
  exportFullTab: string;
  btnCopyJson: string;
  btnCopied: string;
  btnDownloadJson: string;
  btnPrintProof: string;
  checksumLabel: string;
  footerLeft: string;
  footerRight: string;
  simRunning: string;
  simPaused: string;
  shortcutsTitle: string;
  shortcutPlayPause: string;
  shortcutResetCam: string;
  shortcutLanguage: string;
  shortcutToggleLegend: string;
  shortcutClose: string;
  choreographyLabel: string;
  phasePropose: string;
  phaseVote: string;
  phaseByzantine: string;
  phaseFinality: string;
  autoCycleOn: string;
  autoCycleOff: string;
  docsLauncherLabel: string;
  docsLauncherTitle: string;
  tourLabel: string;
  tourStopBadge: string;
  tourPrev: string;
  tourNext: string;
  tourStopExit: string;
  soundOff: string;
  soundOn: string;
  stageLoading: string;
  shortcutTour: string;
  shortcutSound: string;
}

const EN: Translations = {
  brandTitle: 'Chrono BFT',
  brandSubtitle: 'HotStuff 3-Chain · 3f+1 Byzantine Quorum & HLC Observatory',
  twinModeBadge: 'DETERMINISTIC TWIN',
  safetyProven: 'SAFETY PROVEN',
  safetyBreach: 'SAFETY BREACH',
  controlTitle: 'Quorum Controls',
  validatorCountLabel: 'Validators (n)',
  networkDelayLabel: 'Net Delay (Delta)',
  byzantineCoalitionLabel: 'Byzantine Faults (k)',
  partitionSplitLabel: 'Network Partition',
  silentLeaderToggle: 'Silent Leader Timeout',
  targetLeaderToggle: 'Target Active Leader',
  presetsTitle: 'Scenarios',
  presetNominal: 'Nominal 3-Chain',
  presetSilent: 'Pacemaker Recovery',
  presetCoalition: 'Equivocation (k=2)',
  presetStress: 'Breach Stress (k>f)',
  btnAdvanceRound: 'Advance Round',
  btnTriggerPacemaker: 'Pacemaker View-Change',
  btnInjectEquivocation: 'Inject Fault & Slash',
  btnResetGenesis: 'Reset Epoch',
  btnOpenDeepLab: 'Jump to Ledger',
  quorumGaugeTitle: 'Active Voting Power',
  activeStakeCaption: 'Honest Stake',
  thresholdCaption: '2/3+1 Floor',
  stageTitle: '3D Byzantine Amphitheater & Finality Ziggurat',
  camHero: 'Hero',
  camLeader: 'Leader',
  camMacro: 'Macro',
  camTopDown: 'Top',
  lightObsidian: 'Obsidian',
  lightDaylight: 'Light Mode',
  lightMidnight: 'Eclipse',
  btnCutawaySplit: 'Cutaway 60/40',
  cutawayActive: 'Cutaway',
  zoomIn: 'Zoom In',
  zoomOut: 'Zoom Out',
  zoomHint: 'Ctrl+Scroll Zoom',
  autoOrbitOn: 'Orbit On',
  autoOrbitOff: 'Orbit Off',
  legendLeader: 'Leader',
  legendHonest: 'Honest',
  legendSilent: 'Silent',
  legendSlashed: 'Slashed',
  btnSlashNode: 'Slash Node',
  btnRestoreNode: 'Restore Node',
  kpiLatency: 'Finality Latency',
  kpiVotingPower: 'Active Quorum',
  kpiComplexity: 'Msg Complexity',
  kpiEpochView: 'Height / View',
  workbenchTitle: 'Protocol Verification Workbench',
  workbenchSubtitle: 'HotStuff 3-Chain QC · HLC Causality · Correlated Slashing · CometBFT Export',
  secPipeline: '3-Chain QC',
  secScalingHlc: 'Scaling & HLC',
  secSlashing: 'Slashing Ledger',
  secPartitionExport: 'Partition & Export',
  inspectorTitle: 'Validator Cryptographic Dossier',
  inspectorHint: 'Click any obelisk in 3D or pick a validator below',
  fieldValidator: 'Validator',
  fieldStatus: 'State',
  fieldStake: 'Stake (Cur / Init)',
  fieldSlashed: 'Slash Penalty',
  fieldBlsKey: 'BLS12-381 Key',
  fieldLastSig: 'Partial Sig',
  threeChainTitle: 'HotStuff 3-Chain Pipelined Block Lineage',
  qcPhasesTitle: 'Quorum Certificate Phases (Prepare -> Pre-Commit -> Commit -> Decide)',
  eventLedgerTitle: 'Deterministic Consensus Audit Ledger',
  quorumMet: 'QC VERIFIED',
  quorumFailed: 'QUORUM UNMET',
  signersLabel: 'Signers',
  stakeLabel: 'Signed Stake',
  aggSigLabel: 'BLS Aggregate QC',
  bitmaskLabel: 'Signer Bitmask',
  hlcLabTitle: 'Hybrid Logical Clock (HLC) Causality & Skew Guard',
  hlcSkewLabel: 'Injected Remote Clock Skew (ms)',
  hlcGuardSafe: 'MONOTONIC CAUSALITY VERIFIED',
  hlcGuardRejected: 'BYZANTINE CLOCK SKEW REJECTED (>60s)',
  attackControlTitle: 'Byzantine Fault & Slashing Lab',
  attackTypeLabel: 'Attack Vector',
  attackEquivocation: 'Double-Sign Equivocation (5%-33%)',
  attackSilent: 'Silent Leader Omission (Pacemaker)',
  attackCombined: 'Combined Equivocation + Stall',
  fraudProofsTitle: 'Verified Cryptographic Fraud Proofs (DuplicateVoteEvidence)',
  noFraudProofs: 'No equivocation in current round. Inject a fault to verify double-sign fraud proofs and correlated slashing.',
  verifiedConflict: 'CONFLICT VERIFIED',
  voteALabel: 'Vote A — Canonical Branch',
  voteBLabel: 'Vote B — Conflicting Fork',
  slashingCurveTitle: 'Correlated Slashing Penalty Schedule (5% - 33%)',
  validatorLedgerTitle: 'Epoch Validator Stake & Quarantine Ledger',
  pacemakerSummaryTitle: 'Pacemaker Backoff & Timeout Certificate',
  pacemakerIdle: 'Leader responsive — Pacemaker dormant',
  pacemakerRecovered: 'TimeoutCertificate aggregated — leader rotated safely',
  pacemakerHalted: 'Insufficient NEW_VIEW quorum — halted safely',
  latencyChartTitle: 'Finality Latency: HotStuff O(n) vs PBFT O(n^2)',
  phaseChartTitle: 'Safety & Liveness Phase Matrix across f/n',
  intersectionProofTitle: 'Formal Quorum Intersection Lemma Proof',
  exporterTitle: 'CometBFT v0.38 Genesis & Slashing Evidence Exporter',
  exportGenesisTab: 'Genesis JSON',
  exportEvidenceTab: 'Fraud Evidence',
  exportFullTab: 'Full Bundle',
  btnCopyJson: 'Copy JSON',
  btnCopied: 'Copied',
  btnDownloadJson: 'Download .json',
  btnPrintProof: 'A4 Safety Proof PDF',
  checksumLabel: 'SHA-256 Checksum',
  footerLeft: 'Chrono BFT — Deterministic .NET 10 + TypeScript 1:1 Consensus Twin',
  footerRight: 'HotStuff 3-Chain · PBFT · Kulkarni HLC · Strict 3f+1 Safety',
  simRunning: 'Live',
  simPaused: 'Paused',
  shortcutsTitle: 'Shortcuts',
  shortcutPlayPause: 'Play / Pause Motion',
  shortcutResetCam: 'Reset 3D Camera',
  shortcutLanguage: 'Toggle EN / VI',
  shortcutToggleLegend: 'Shortcuts Help',
  shortcutClose: 'Close',
  choreographyLabel: 'Activity Choreography',
  phasePropose: '01 Leader Propose',
  phaseVote: '02 2f+1 Vote',
  phaseByzantine: '03 Byzantine Trap',
  phaseFinality: '04 Finality Lock',
  autoCycleOn: 'Auto On',
  autoCycleOff: 'Auto Off',
  docsLauncherLabel: 'Docs & Tech',
  docsLauncherTitle: 'Open Project Documentation & Engineering Dossier',
  tourLabel: 'Tour',
  tourStopBadge: 'TOUR',
  tourPrev: 'Prev',
  tourNext: 'Next',
  tourStopExit: 'Exit',
  soundOff: 'Sound: OFF',
  soundOn: 'Sound: ON',
  stageLoading: 'INITIALIZING 3D BFT OBSERVATORY...',
  shortcutTour: 'Toggle 4-Stop Tour',
  shortcutSound: 'Toggle Observatory Sound'
};

const VI: Translations = {
  brandTitle: 'Chrono BFT',
  brandSubtitle: 'Đài Quan Sát Đồng Thuận HotStuff 3f+1 & Đồng Hồ HLC',
  twinModeBadge: 'BẢN SAO XÁC ĐỊNH',
  safetyProven: 'AN TOÀN ĐẢM BẢO',
  safetyBreach: 'NGUY CƠ PHÂN NHÁNH',
  controlTitle: 'Điều Khiển Quorum',
  validatorCountLabel: 'Số Validator (n)',
  networkDelayLabel: 'Độ Trễ Mạng (ms)',
  byzantineCoalitionLabel: 'Nút Gian Lận (k)',
  partitionSplitLabel: 'Phân Tách Mạng',
  silentLeaderToggle: 'Leader Im Lặng',
  targetLeaderToggle: 'Nhắm Leader Hiện Tại',
  presetsTitle: 'Kịch Bản',
  presetNominal: 'Chốt Khối Chuẩn',
  presetSilent: 'Đổi View Pacemaker',
  presetCoalition: 'Ký Đúp (k=2)',
  presetStress: 'Vượt Ngưỡng (k>f)',
  btnAdvanceRound: 'Chạy Vòng Mới',
  btnTriggerPacemaker: 'Đổi View Pacemaker',
  btnInjectEquivocation: 'Tiêm Lỗi & Slash',
  btnResetGenesis: 'Đặt Lại Epoch',
  btnOpenDeepLab: 'Mở Bảng Kiểm',
  quorumGaugeTitle: 'Quyền Biểu Quyết',
  activeStakeCaption: 'Stake Trung Thực',
  thresholdCaption: 'Ngưỡng 2/3+1',
  stageTitle: 'Khán Đài Byzantine 3D & Tháp Chốt Khối',
  camHero: 'Toàn Cảnh',
  camLeader: 'Leader',
  camMacro: 'Cận Cảnh',
  camTopDown: 'Từ Trên',
  lightObsidian: 'Hắc Diện',
  lightDaylight: 'Ban Ngày',
  lightMidnight: 'Nhật Thực',
  btnCutawaySplit: 'Mặt Cắt 60/40',
  cutawayActive: 'Mặt Cắt',
  zoomIn: 'Phóng To',
  zoomOut: 'Thu Nhỏ',
  zoomHint: 'Ctrl+Cuộn Zoom',
  autoOrbitOn: 'Xoay Bật',
  autoOrbitOff: 'Xoay Tắt',
  legendLeader: 'Leader',
  legendHonest: 'Trung Thực',
  legendSilent: 'Im Lặng',
  legendSlashed: 'Bị Slash',
  btnSlashNode: 'Slash Nút',
  btnRestoreNode: 'Khôi Phục',
  kpiLatency: 'Độ Trễ Chốt',
  kpiVotingPower: 'Quorum Hiện Tại',
  kpiComplexity: 'Độ Phức Tạp Tin',
  kpiEpochView: 'Chiều Cao / View',
  workbenchTitle: 'Xưởng Kiểm Chứng Giao Thức',
  workbenchSubtitle: 'Chuỗi QC 3-Chain · Đồng Hồ HLC · Cắt Stake · Xuất CometBFT',
  secPipeline: 'Chuỗi QC',
  secScalingHlc: 'Tải & HLC',
  secSlashing: 'Sổ Slashing',
  secPartitionExport: 'Phân Tách & Xuất',
  inspectorTitle: 'Hồ Sơ Mật Mã Validator',
  inspectorHint: 'Nhấp cột obelisk 3D hoặc chọn nút bên dưới',
  fieldValidator: 'Validator',
  fieldStatus: 'Trạng Thái',
  fieldStake: 'Stake (Hiện / Gốc)',
  fieldSlashed: 'Mức Phạt Slash',
  fieldBlsKey: 'Khóa BLS12-381',
  fieldLastSig: 'Chữ Ký Cục Bộ',
  threeChainTitle: 'Phả Hệ Khối Ống Dẫn HotStuff 3-Chain',
  qcPhasesTitle: 'Các Pha Chứng Chỉ Quorum (Prepare -> Pre-Commit -> Commit -> Decide)',
  eventLedgerTitle: 'Nhật Ký Kiểm Toán Đồng Thuận',
  quorumMet: 'ĐẠT QUORUM',
  quorumFailed: 'THIẾU QUORUM',
  signersLabel: 'Nút Ký',
  stakeLabel: 'Stake Ký',
  aggSigLabel: 'Chữ Ký Tổng BLS',
  bitmaskLabel: 'Mặt Nạ Bit',
  hlcLabTitle: 'Đồng Hồ Lai HLC & Chặn Lệch Thời Gian Byzantine',
  hlcSkewLabel: 'Độ Lệch Đồng Hồ Từ Xa (ms)',
  hlcGuardSafe: 'TÍNH ĐƠN ĐIỆU NHÂN QUẢ HỢP LỆ',
  hlcGuardRejected: 'TỪ CHỐI LỆCH ĐỒNG HỒ BYZANTINE (>60s)',
  attackControlTitle: 'Phòng Thí Nghiệm Gian Lận & Slashing',
  attackTypeLabel: 'Vector Tấn Công',
  attackEquivocation: 'Ký Đúp Xung Đột (Phạt 5%-33%)',
  attackSilent: 'Leader Im Lặng (Đổi View)',
  attackCombined: 'Kết Hợp Ký Đúp + Treo Leader',
  fraudProofsTitle: 'Bằng Chứng Gian Lận Mật Mã (DuplicateVoteEvidence)',
  noFraudProofs: 'Chưa có hành vi ký đúp. Hãy tiêm lỗi gian lận để xem bằng chứng và mức phạt tương quan.',
  verifiedConflict: 'ĐÃ XÁC MINH XUNG ĐỘT',
  voteALabel: 'Phiếu A — Nhánh Chính',
  voteBLabel: 'Phiếu B — Nhánh Xung Đột',
  slashingCurveTitle: 'Biểu Đồ Phạt Slashing Tương Quan (5% - 33%)',
  validatorLedgerTitle: 'Sổ Cái Stake & Cách Ly Epoch',
  pacemakerSummaryTitle: 'Lùi Lũy Thừa Pacemaker & Chứng Chỉ Timeout',
  pacemakerIdle: 'Leader ổn định — Pacemaker ở chế độ chờ',
  pacemakerRecovered: 'Đã tổng hợp TimeoutCertificate — chuyển Leader an toàn',
  pacemakerHalted: 'Thiếu phiếu NEW_VIEW — tạm dừng bảo toàn an toàn',
  latencyChartTitle: 'Độ Trễ Chốt: HotStuff O(n) vs PBFT O(n^2)',
  phaseChartTitle: 'Ma Trận An Toàn & Khả Dụng theo f/n',
  intersectionProofTitle: 'Chứng Minh Bổ Đề Giao Nhau Quorum',
  exporterTitle: 'Xuất Genesis CometBFT v0.38 & Bằng Chứng Slashing',
  exportGenesisTab: 'Genesis JSON',
  exportEvidenceTab: 'Bằng Chứng',
  exportFullTab: 'Gói Đầy Đủ',
  btnCopyJson: 'Chép JSON',
  btnCopied: 'Đã Chép',
  btnDownloadJson: 'Tải .json',
  btnPrintProof: 'In Báo Cáo A4 PDF',
  checksumLabel: 'Mã SHA-256',
  footerLeft: 'Chrono BFT — Bản Sao Đồng Thuận 1:1 .NET 10 + TypeScript',
  footerRight: 'HotStuff 3-Chain · PBFT · Kulkarni HLC · An Toàn 3f+1',
  simRunning: 'Chạy',
  simPaused: 'Dừng',
  shortcutsTitle: 'Phím Tắt',
  shortcutPlayPause: 'Chạy / Dừng Cảnh 3D',
  shortcutResetCam: 'Đặt Lại Góc Nhìn',
  shortcutLanguage: 'Đổi Ngôn Ngữ EN / VI',
  shortcutToggleLegend: 'Ẩn / Hiện Phím Tắt',
  shortcutClose: 'Đóng',
  choreographyLabel: 'Kịch Bản Đồng Thuận',
  phasePropose: '01 Đề Xuất Khối Mới',
  phaseVote: '02 Biểu Quyết Quorum 2f+1',
  phaseByzantine: '03 Cô Lập Nút Gian Lận BFT',
  phaseFinality: '04 Chốt Khối Bất Biến',
  autoCycleOn: 'Tự Động: Bật',
  autoCycleOff: 'Tự Động: Tắt',
  docsLauncherLabel: 'Tài Liệu',
  docsLauncherTitle: 'Mở Tài Liệu & Hồ Sơ Kỹ Thuật Dự Án',
  tourLabel: 'Tham Quan',
  tourStopBadge: 'CHẶNG',
  tourPrev: 'Trước',
  tourNext: 'Tiếp',
  tourStopExit: 'Thoát',
  soundOff: 'Âm Thanh: TẮT',
  soundOn: 'Âm Thanh: BẬT',
  stageLoading: 'ĐANG KHỞI TẠO ĐÀI QUAN SÁT BFT 3D...',
  shortcutTour: 'Bật / Tắt Tham Quan 4 Chặng',
  shortcutSound: 'Bật / Tắt Âm Thanh Đài Quan Sát'
};

export function getTranslations(lang: Language): Translations {
  return lang === 'vi' ? VI : EN;
}
