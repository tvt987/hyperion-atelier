import type { Language } from '../engine/types';

export interface Translations {
  brandTitle: string;
  brandSubtitle: string;
  safetyProven: string;
  safetyBreach: string;
  tabRing: string;
  tabPipeline: string;
  tabSlashing: string;
  tabLiveness: string;
  controlTitle: string;
  validatorCountLabel: string;
  networkDelayLabel: string;
  byzantineCoalitionLabel: string;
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
  quorumGaugeTitle: string;
  activeStakeCaption: string;
  thresholdCaption: string;
  stageTitle: string;
  camRing: string;
  camLeader: string;
  camTopDown: string;
  autoOrbitOn: string;
  autoOrbitOff: string;
  legendLeader: string;
  legendHonest: string;
  legendSilent: string;
  legendSlashed: string;
  legendVoteBeam: string;
  kpiLatency: string;
  kpiVotingPower: string;
  kpiComplexity: string;
  kpiEpochView: string;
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
  checksumLabel: string;
  footerLeft: string;
  footerRight: string;
  fpsLabel: string;
  simRunning: string;
  simPaused: string;
  shortcutsTitle: string;
  shortcutTabs: string;
  shortcutPlayPause: string;
  shortcutResetCam: string;
  shortcutLanguage: string;
  shortcutToggleLegend: string;
  shortcutClose: string;
}

const EN: Translations = {
  brandTitle: 'Chrono BFT',
  brandSubtitle: 'HotStuff / Tendermint 3f+1 Consensus, Quorum Ring & Equivocation Slashing Lab',
  safetyProven: 'SAFETY PROVEN',
  safetyBreach: 'SAFETY BREACH RISK',
  tabRing: '3D Validator Ring',
  tabPipeline: '3-Chain QC Pipeline',
  tabSlashing: 'Equivocation & Slashing',
  tabLiveness: 'Liveness & Export',
  controlTitle: 'Consensus Control Deck',
  validatorCountLabel: 'Validator Set (n)',
  networkDelayLabel: 'Network Delay (Delta)',
  byzantineCoalitionLabel: 'Byzantine Equivocators (k)',
  silentLeaderToggle: 'Simulate Silent Leader Timeout',
  targetLeaderToggle: 'Include Active Leader in Attack',
  presetsTitle: 'Deterministic Scenarios',
  presetNominal: 'Nominal 3-Chain Finality',
  presetSilent: 'Silent Leader Pacemaker Recovery',
  presetCoalition: 'Double-Sign Coalition (k=2)',
  presetStress: 'Byzantine Breach Stress (k > f)',
  btnAdvanceRound: 'Advance 3-Chain Round',
  btnTriggerPacemaker: 'Trigger Pacemaker View-Change',
  btnInjectEquivocation: 'Inject Equivocation & Slash',
  btnResetGenesis: 'Reset Genesis Epoch',
  quorumGaugeTitle: 'Active Quorum Voting Power',
  activeStakeCaption: 'Active Honest',
  thresholdCaption: '2/3+1 Threshold',
  stageTitle: '3D Validator Quorum Ring & Commit Crystal',
  camRing: 'RING',
  camLeader: 'LEADER',
  camTopDown: 'TOP-DOWN',
  autoOrbitOn: 'ORBIT ON',
  autoOrbitOff: 'ORBIT PAUSED',
  legendLeader: 'Active Leader',
  legendHonest: 'Honest Voter',
  legendSilent: 'Silent Timeout',
  legendSlashed: 'Slashed / Quarantined',
  legendVoteBeam: 'BLS Vote Beam',
  kpiLatency: 'Finality Latency',
  kpiVotingPower: 'Active Quorum',
  kpiComplexity: 'Message Scaling',
  kpiEpochView: 'Height / View',
  inspectorTitle: 'Selected Validator Cryptographic Dossier',
  inspectorHint: 'Click any monolith in the 3D ring or select a validator badge below',
  fieldValidator: 'Validator / Moniker',
  fieldStatus: 'Consensus State',
  fieldStake: 'Current / Initial Stake',
  fieldSlashed: 'Correlated Slash Burn',
  fieldBlsKey: 'BLS12-381 Public Key',
  fieldLastSig: 'Latest Partial Signature',
  threeChainTitle: 'HotStuff 3-Chain Pipelined Block Lineage',
  qcPhasesTitle: 'Quorum Certificate Phases (Prepare -> Pre-Commit -> Commit -> Decide)',
  eventLedgerTitle: 'Deterministic Consensus Audit Ledger',
  quorumMet: 'QC VERIFIED',
  quorumFailed: 'QUORUM UNMET',
  signersLabel: 'Signers',
  stakeLabel: 'Signed Stake',
  aggSigLabel: 'BLS Aggregate QC',
  bitmaskLabel: 'Signer Bitmask',
  attackControlTitle: 'Byzantine Fault & Slashing Lab',
  attackTypeLabel: 'Attack Vector',
  attackEquivocation: 'Double-Signing Equivocation (5%-33% Slash)',
  attackSilent: 'Silent Leader Omission (Pacemaker View-Change)',
  attackCombined: 'Combined Equivocation + Leader Stall',
  fraudProofsTitle: 'Verified Cryptographic Fraud Proofs (DuplicateVoteEvidence)',
  noFraudProofs: 'No equivocation detected in the current round. Inject a double-sign attack to generate verifiable fraud proofs and inspect correlated stake slashing.',
  verifiedConflict: 'CONFLICT VERIFIED',
  voteALabel: 'Vote A — Canonical Branch',
  voteBLabel: 'Vote B — Conflicting Fork',
  slashingCurveTitle: 'Correlated Slashing Penalty Schedule (5% – 33%)',
  validatorLedgerTitle: 'Epoch Validator Stake & Quarantine Ledger',
  pacemakerSummaryTitle: 'Pacemaker Exponential Backoff & Timeout Certificate',
  pacemakerIdle: 'Nominal leader liveness — Pacemaker timer dormant',
  pacemakerRecovered: 'TimeoutCertificate aggregated — leader rotated safely',
  pacemakerHalted: 'Insufficient NEW_VIEW quorum — safety preserved while halted',
  latencyChartTitle: 'Finality Latency (ms) vs Validator Count n: HotStuff O(n) vs PBFT O(n^2)',
  phaseChartTitle: 'Safety & Liveness Phase Diagram across Byzantine Fraction f/n',
  intersectionProofTitle: 'Formal Quorum Intersection Lemma Proof',
  exporterTitle: 'CometBFT v0.38 Genesis & Slashing Evidence Exporter',
  exportGenesisTab: 'CometBFT Genesis JSON',
  exportEvidenceTab: 'DuplicateVoteEvidence',
  exportFullTab: 'Signed Full Bundle',
  btnCopyJson: 'Copy JSON',
  btnCopied: 'Copied',
  btnDownloadJson: 'Download .json',
  checksumLabel: 'SHA-256 Bundle Checksum',
  footerLeft: 'Chrono BFT v3.0 — Deterministic .NET 10 + TypeScript 1:1 Consensus Twin',
  footerRight: 'HotStuff 3-Chain / CometBFT ABCI Spec | Strict 3f+1 Quorum Safety',
  fpsLabel: 'FRAME TELEMETRY',
  simRunning: 'LIVE',
  simPaused: 'PAUSED',
  shortcutsTitle: 'Studio Shortcuts',
  shortcutTabs: 'Switch Observatory Views',
  shortcutPlayPause: 'Play / Pause Quorum Motion',
  shortcutResetCam: 'Reset 3D Camera',
  shortcutLanguage: 'Toggle EN / VI',
  shortcutToggleLegend: 'Toggle Legend',
  shortcutClose: 'Close'
};

const VI: Translations = {
  brandTitle: 'Chrono BFT',
  brandSubtitle: 'Phòng Thí Nghiệm Đồng Thuận HotStuff / Tendermint 3f+1, Vòng Validator 3D & Slashing',
  safetyProven: 'AN TOÀN ĐƯỢC CHỨNG MINH',
  safetyBreach: 'NGUY CƠ PHÁ VỠ AN TOÀN',
  tabRing: 'Vòng Validator 3D',
  tabPipeline: 'Chuỗi QC 3-Chain',
  tabSlashing: 'Gian Lận & Slashing',
  tabLiveness: 'Khả Dụng & Xuất JSON',
  controlTitle: 'Bảng Điều Khiển Đồng Thuận',
  validatorCountLabel: 'Số Lượng Validator (n)',
  networkDelayLabel: 'Độ Trễ Mạng (Delta)',
  byzantineCoalitionLabel: 'Nút Ký Hai Lần Byzantine (k)',
  silentLeaderToggle: 'Giả Lập Leader Im Lặng (Timeout)',
  targetLeaderToggle: 'Nhắm Vào Leader Hiện Hành',
  presetsTitle: 'Kịch Bản Xác Định',
  presetNominal: 'Chốt Khối 3-Chain Chuẩn',
  presetSilent: 'Khôi Phục Pacemaker Khi Leader Im Lặng',
  presetCoalition: 'Liên Minh Ký Đúp (k=2)',
  presetStress: 'Vượt Ngưỡng Byzantine (k > f)',
  btnAdvanceRound: 'Chạy Vòng 3-Chain Tiếp Theo',
  btnTriggerPacemaker: 'Kích Hoạt Đổi View Pacemaker',
  btnInjectEquivocation: 'Tiêm Gian Lận & Thực Thi Slash',
  btnResetGenesis: 'Khởi Tạo Lại Epoch Genesis',
  quorumGaugeTitle: 'Quyền Biểu Quyết Quorum Hiện Hành',
  activeStakeCaption: 'Trung Thực Hoạt Động',
  thresholdCaption: 'Ngưỡng 2/3+1',
  stageTitle: 'Vòng Quorum Validator 3D & Tinh Thể Commit',
  camRing: 'VÒNG RING',
  camLeader: 'LEADER',
  camTopDown: 'TỪ TRÊN',
  autoOrbitOn: 'XOAY TỰ ĐỘNG',
  autoOrbitOff: 'DỪNG XOAY',
  legendLeader: 'Leader Hiện Tại',
  legendHonest: 'Nút Trung Thực',
  legendSilent: 'Im Lặng (Timeout)',
  legendSlashed: 'Bị Slash / Cách Ly',
  legendVoteBeam: 'Tia Phiếu BLS',
  kpiLatency: 'Độ Trễ Chốt Khối',
  kpiVotingPower: 'Quorum Hoạt Động',
  kpiComplexity: 'Tối Ưu Thông Điệp',
  kpiEpochView: 'Chiều Cao / View',
  inspectorTitle: 'Hồ Sơ Mật Mã Validator Đang Chọn',
  inspectorHint: 'Nhấp vào khối trụ trong cảnh 3D hoặc chọn mã validator bên dưới',
  fieldValidator: 'Validator / Tên Định Danh',
  fieldStatus: 'Trạng Thái Đồng Thuận',
  fieldStake: 'Stake Hiện Tại / Ban Đầu',
  fieldSlashed: 'Mức Phạt Slashing Tương Quan',
  fieldBlsKey: 'Khóa Công Khai BLS12-381',
  fieldLastSig: 'Chữ Ký Cục Bộ Gần Nhất',
  threeChainTitle: 'Phả Hệ Khối Ống Dẫn HotStuff 3-Chain',
  qcPhasesTitle: 'Các Pha Chứng Chỉ Quorum (Prepare -> Pre-Commit -> Commit -> Decide)',
  eventLedgerTitle: 'Nhật Ký Kiểm Toán Đồng Thuận Xác Định',
  quorumMet: 'ĐẠT CHUẨN QC',
  quorumFailed: 'KHÔNG ĐẠT QUORUM',
  signersLabel: 'Số Nút Ký',
  stakeLabel: 'Stake Đã Ký',
  aggSigLabel: 'Chữ Ký Tổng Hợp BLS QC',
  bitmaskLabel: 'Mặt Nạ Bit Người Ký',
  attackControlTitle: 'Phòng Thí Nghiệm Tấn Công Byzantine & Slashing',
  attackTypeLabel: 'Vector Tấn Công',
  attackEquivocation: 'Ký Đúp Xung Đột (Phạt Slash 5%-33%)',
  attackSilent: 'Leader Im Lặng (Đổi View Pacemaker)',
  attackCombined: 'Kết Hợp Ký Đúp + Treo Leader',
  fraudProofsTitle: 'Bằng Chứng Gian Lận Mật Mã (DuplicateVoteEvidence)',
  noFraudProofs: 'Chưa ghi nhận hành vi ký đúp trong vòng hiện tại. Hãy tiêm tấn công gian lận để sinh bằng chứng mật mã và kiểm tra mức cắt giảm stake tương quan.',
  verifiedConflict: 'ĐÃ XÁC MINH XUNG ĐỘT',
  voteALabel: 'Phiếu A — Nhánh Chính Thức',
  voteBLabel: 'Phiếu B — Nhánh Phân Tách',
  slashingCurveTitle: 'Biểu Đồ Phạt Slashing Tương Quan (5% – 33%)',
  validatorLedgerTitle: 'Sổ Cái Stake & Trạng Thái Cách Ly Epoch',
  pacemakerSummaryTitle: 'Lùi Lũy Thừa Pacemaker & Chứng Chỉ Timeout',
  pacemakerIdle: 'Leader phản hồi ổn định — Bộ định thời Pacemaker ở chế độ chờ',
  pacemakerRecovered: 'Đã tổng hợp TimeoutCertificate — Chuyển giao Leader an toàn',
  pacemakerHalted: 'Không đủ phiếu NEW_VIEW — Tạm dừng để bảo toàn tính an toàn',
  latencyChartTitle: 'Độ Trễ Finality (ms) theo Số Validator n: HotStuff O(n) vs PBFT O(n^2)',
  phaseChartTitle: 'Biểu Đồ Pha An Toàn & Khả Dụng theo Tỷ Lệ Byzantine f/n',
  intersectionProofTitle: 'Chứng Minh Hình Thức Bổ Đề Giao Nhau Quorum',
  exporterTitle: 'Trình Xuất Genesis CometBFT v0.38 & Bằng Chứng Slashing',
  exportGenesisTab: 'Genesis CometBFT JSON',
  exportEvidenceTab: 'Bằng Chứng Ký Đúp',
  exportFullTab: 'Gói Ký Đầy Đủ',
  btnCopyJson: 'Sao Chép JSON',
  btnCopied: 'Đã Sao Chép',
  btnDownloadJson: 'Tải Xuống .json',
  checksumLabel: 'Mã Kiểm Toàn Vẹn SHA-256',
  footerLeft: 'Chrono BFT v3.0 — Bản Sao Đồng Thuận 1:1 .NET 10 + TypeScript',
  footerRight: 'Chuẩn HotStuff 3-Chain / CometBFT ABCI | Bất Biến An Toàn 3f+1',
  fpsLabel: 'NHỊP KHUNG HÌNH',
  simRunning: 'ĐANG CHẠY',
  simPaused: 'TẠM DỪNG',
  shortcutsTitle: 'Phím Tắt Studio',
  shortcutTabs: 'Chuyển Thẻ Quan Sát',
  shortcutPlayPause: 'Chạy / Tạm Dừng Quorum',
  shortcutResetCam: 'Đặt Lại Góc Nhìn 3D',
  shortcutLanguage: 'Đổi Ngôn Ngữ EN / VI',
  shortcutToggleLegend: 'Ẩn / Hiện Bảng Phím',
  shortcutClose: 'Đóng'
};

export function getTranslations(lang: Language): Translations {
  return lang === 'vi' ? VI : EN;
}
