import { useState } from 'react';
import { formatMoney } from '../engine/marketplaceEngine';
import type {
  AccountRole,
  Currency,
  DisputeCase,
  DisputeReason,
  EscrowStatus,
  Lang,
  OrderGroup,
  UserAccount,
} from '../engine/types';
import { IconCheck } from './StudioIcons';

interface DisputeCenterViewProps {
  readonly lang: Lang;
  readonly currency: Currency;
  readonly currentUser: UserAccount | null;
  readonly activeMode: AccountRole;
  readonly orders: readonly OrderGroup[];
  readonly disputes: readonly DisputeCase[];
  readonly prefillSubOrderId: string | null;
  readonly onSwitchMode: (mode: AccountRole) => void;
  readonly onRequireLogin: (reason: string) => void;
  readonly onOpenDispute: (payload: {
    orderGroupId: string;
    subOrderId: string;
    reason: DisputeReason;
    claimText: string;
    hasUnboxVideo: boolean;
    hasCarrierWeightMismatch: boolean;
    evidenceCode: string;
    requestedRefundVnd: number;
  }) => void;
  readonly onSellerRespond: (
    disputeId: string,
    action: {
      decision: 'ACCEPT_FULL_REFUND' | 'OFFER_PARTIAL' | 'ESCALATE_ARBITER';
      proposedPartialRefundVnd?: number;
      providedPackingCctv: boolean;
      note: string;
    },
  ) => void;
  readonly onBuyerAcceptPartial: (disputeId: string) => void;
  readonly onBuyerEscalate: (disputeId: string) => void;
  readonly onArbiterVerdict: (disputeId: string) => void;
}

const STATUS_META: Record<EscrowStatus, { vi: string; en: string; cls: string }> = {
  HELD_IN_ESCROW: { vi: 'Đang Ký Quỹ Escrow', en: 'Held in Escrow', cls: 'nm-tag-emerald' },
  DISPUTE_OPENED: { vi: 'Đang Khiếu Nại · Chờ Shop (48H)', en: 'Dispute Open · Seller SLA', cls: 'nm-flash-tag' },
  SELLER_RESPONDED: { vi: 'Shop Đề Xuất Hòa Giải', en: 'Seller Partial Offer', cls: 'nm-tag-amber' },
  ESCALATED_ARBITER: { vi: 'Chờ Trọng Tài Sàn Phán Quyết', en: 'Awaiting Arbiter Verdict', cls: 'nm-tag-live' },
  REFUNDED_FULL: { vi: 'Đã Hoàn Tiền 100% Về Ví', en: 'Refunded 100% to Wallet', cls: 'nm-tag-emerald' },
  REFUNDED_PARTIAL: { vi: 'Hoàn Một Phần · Đã Tất Toán', en: 'Partial Refund Settled', cls: 'nm-tag-emerald' },
  RELEASED_TO_SELLER: { vi: 'Đã Giải Ngân Cho Shop', en: 'Released to Seller', cls: 'nm-tag-emerald' },
};

const REASON_LABELS: Record<DisputeReason, { vi: string; en: string }> = {
  DAMAGED_ITEM: { vi: 'Hàng lỗi kỹ thuật / móp vỡ khi nhận', en: 'Damaged / Defective on arrival' },
  WRONG_VARIANT_OR_MISSING: { vi: 'Giao sai màu, sai size hoặc thiếu phụ kiện', en: 'Wrong variant / Missing parts' },
  NOT_AS_DESCRIBED_3D: { vi: 'Sản phẩm không đúng mô tả mẫu 3D / Live', en: 'Not matching 3D / Live showcase' },
  NEVER_DELIVERED: { vi: 'Đơn báo giao nhưng chưa nhận được hàng', en: 'Marked delivered but never received' },
};

export function DisputeCenterView({
  lang,
  currency,
  currentUser,
  activeMode,
  orders,
  disputes,
  prefillSubOrderId,
  onSwitchMode,
  onRequireLogin,
  onOpenDispute,
  onSellerRespond,
  onBuyerAcceptPartial,
  onBuyerEscalate,
  onArbiterVerdict,
}: DisputeCenterViewProps) {
  const eligibleSubOrders = orders.flatMap((o) =>
    o.subOrders
      .filter((s) => s.escrowStatus === 'HELD_IN_ESCROW')
      .map((s) => ({ orderGroupId: o.orderGroupId, sub: s })),
  );

  const [selectedSubId, setSelectedSubId] = useState(
    prefillSubOrderId ?? eligibleSubOrders[0]?.sub.subOrderId ?? '',
  );
  const [reason, setReason] = useState<DisputeReason>('DAMAGED_ITEM');
  const [claimText, setClaimText] = useState('');
  const [hasUnboxVideo, setHasUnboxVideo] = useState(true);
  const [hasWeightMismatch, setHasWeightMismatch] = useState(false);
  const [evidenceCode, setEvidenceCode] = useState('VID-UNBOX-2612-HD.MP4');
  const [refundPct, setRefundPct] = useState(100);

  // Seller response per-dispute scratch state
  const [sellerNotes, setSellerNotes] = useState<Record<string, string>>({});
  const [sellerCctv, setSellerCctv] = useState<Record<string, boolean>>({});
  const [partialPct, setPartialPct] = useState<Record<string, number>>({});

  const activeSubEntry =
    eligibleSubOrders.find((e) => e.sub.subOrderId === selectedSubId) ?? eligibleSubOrders[0] ?? null;

  const frozenTotalVnd = disputes
    .filter((d) => d.status === 'DISPUTE_OPENED' || d.status === 'SELLER_RESPONDED' || d.status === 'ESCALATED_ARBITER')
    .reduce((s, d) => s + d.escrowAmountVnd, 0);

  const handleOpenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireLogin('Vui lòng đăng nhập để mở hồ sơ tranh chấp & đóng băng ký quỹ Escrow.');
      return;
    }
    if (!activeSubEntry) return;
    onOpenDispute({
      orderGroupId: activeSubEntry.orderGroupId,
      subOrderId: activeSubEntry.sub.subOrderId,
      reason,
      claimText: claimText.trim() || REASON_LABELS[reason][lang],
      hasUnboxVideo,
      hasCarrierWeightMismatch: hasWeightMismatch,
      evidenceCode,
      requestedRefundVnd: Math.round((activeSubEntry.sub.payableVnd * refundPct) / 100),
    });
    setClaimText('');
  };

  return (
    <section className="nm-panel-stack">
      <div className="nm-seller-header">
        <div>
          <span className="nm-tag-live">ESCROW 7-STATE ENGINE · SLA 48H</span>
          <h2>
            {lang === 'vi'
              ? 'Trung Tâm Giải Quyết Tranh Chấp & Ký Quỹ Escrow'
              : 'Order Dispute Resolution & Escrow Arbitration Center'}
          </h2>
          <p className="nm-muted-xs">
            {lang === 'vi'
              ? 'Tiền thanh toán luôn được giữ tại Ký Quỹ Sàn. Chuyển đổi vai trò bên phải để trải nghiệm đủ 3 góc nhìn: Người Mua mở khiếu nại → Shop phản hồi/nộp CCTV → Trọng Tài Sàn phán quyết.'
              : 'Buyer funds stay locked in Platform Escrow until confirmed or arbitrated. Switch perspectives to test Buyer, Seller & Arbiter workflows end-to-end.'}
          </p>
        </div>

        <div className="nm-shop-switcher">
          {(
            [
              { id: 'buyer', vi: 'Góc Người Mua', en: 'Buyer View' },
              { id: 'seller', vi: 'Góc Chủ Shop', en: 'Seller View' },
              { id: 'arbiter', vi: 'Góc Trọng Tài Sàn', en: 'Arbiter View' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              className={`nm-var-pill ${activeMode === r.id ? 'active' : ''}`}
              onClick={() => onSwitchMode(r.id)}
            >
              {r[lang]}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="nm-kpi-row">
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Tiền Đang Đóng Băng Escrow' : 'Frozen Escrow Pool'}</span>
          <strong style={{ color: '#EE4D2D' }}>{formatMoney(frozenTotalVnd, currency)}</strong>
          <small className="nm-muted-xs">Bảo vệ 100% người mua &amp; shop</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Vụ Đang Xử Lý' : 'Active Disputes'}</span>
          <strong>
            {
              disputes.filter(
                (d) =>
                  d.status === 'DISPUTE_OPENED' ||
                  d.status === 'SELLER_RESPONDED' ||
                  d.status === 'ESCALATED_ARBITER',
              ).length
            }
          </strong>
          <small className="nm-muted-xs">SLA phản hồi tối đa 48 giờ</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Đã Tất Toán Hoàn Tiền' : 'Refunded Cases'}</span>
          <strong className="nm-save-line">
            {disputes.filter((d) => d.status === 'REFUNDED_FULL' || d.status === 'REFUNDED_PARTIAL').length}
          </strong>
          <small className="nm-muted-xs">Hoàn tức thì vào Ví NovaPay</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Đã Giải Ngân Cho Shop' : 'Released to Shop'}</span>
          <strong>{disputes.filter((d) => d.status === 'RELEASED_TO_SELLER').length}</strong>
          <small className="nm-muted-xs">Đối chiếu CCTV đóng gói</small>
        </div>
      </div>

      {/* Buyer Create New Dispute Panel */}
      {activeMode === 'buyer' && (
        <div className="nm-table-card">
          <h4>{lang === 'vi' ? 'Mở Hồ Sơ Tranh Chấp / Yêu Cầu Trả Hàng Hoàn Tiền Mới' : 'Open New Return / Refund Dispute'}</h4>
          {eligibleSubOrders.length === 0 ? (
            <p className="nm-muted-xs">
              {lang === 'vi'
                ? 'Tất cả đơn con hiện tại đã mở tranh chấp hoặc hoàn tất. Hãy đặt thêm 1 đơn hàng mới từ Giỏ Hàng để mở hồ sơ tranh chấp mới!'
                : 'No held sub-orders available. Place a new order from the Cart to test opening a fresh dispute!'}
            </p>
          ) : (
            <form onSubmit={handleOpenSubmit} className="nm-dispute-form">
              <div className="nm-two-col">
                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Chọn đơn con đang ký quỹ Escrow' : 'Select Held Sub-Order'}</label>
                  <select
                    value={activeSubEntry?.sub.subOrderId ?? ''}
                    onChange={(e) => setSelectedSubId(e.target.value)}
                    className="nm-input"
                  >
                    {eligibleSubOrders.map(({ orderGroupId, sub }) => (
                      <option key={sub.subOrderId} value={sub.subOrderId}>
                        #{orderGroupId} · {sub.shopName} · {formatMoney(sub.payableVnd, currency)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Lý do khiếu nại' : 'Dispute Reason'}</label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value as DisputeReason)}
                    className="nm-input"
                  >
                    {(Object.keys(REASON_LABELS) as DisputeReason[]).map((r) => (
                      <option key={r} value={r}>
                        {REASON_LABELS[r][lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="nm-two-col">
                <div className="nm-field-group">
                  <label>
                    {lang === 'vi'
                      ? `Mức yêu cầu hoàn tiền (${refundPct}% = ${formatMoney(
                          Math.round(((activeSubEntry?.sub.payableVnd ?? 0) * refundPct) / 100),
                          currency,
                        )})`
                      : `Requested Refund (${refundPct}%)`}
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={10}
                    value={refundPct}
                    onChange={(e) => setRefundPct(Number(e.target.value))}
                  />
                </div>
                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Mã bằng chứng Video/Ảnh' : 'Evidence Reference Code'}</label>
                  <input
                    type="text"
                    value={evidenceCode}
                    onChange={(e) => setEvidenceCode(e.target.value)}
                    className="nm-input"
                  />
                </div>
              </div>

              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Mô tả chi tiết tình trạng hàng hóa' : 'Detailed Claim Statement'}</label>
                <input
                  type="text"
                  value={claimText}
                  onChange={(e) => setClaimText(e.target.value)}
                  className="nm-input"
                  placeholder={
                    lang === 'vi'
                      ? 'VD: Mở hộp có quay video nguyên seal, phát hiện trầy xước/thiếu cáp sạc...'
                      : 'Describe defects or mismatch with unboxing evidence...'
                  }
                />
              </div>

              <div className="nm-evidence-checks">
                <label className="nm-check-chip">
                  <input
                    type="checkbox"
                    checked={hasUnboxVideo}
                    onChange={(e) => setHasUnboxVideo(e.target.checked)}
                  />
                  <span>{lang === 'vi' ? 'Đính kèm Video mở hộp liền mạch (+45đ bằng chứng)' : 'Continuous Unbox Video (+45 pts)'}</span>
                </label>
                <label className="nm-check-chip">
                  <input
                    type="checkbox"
                    checked={hasWeightMismatch}
                    onChange={(e) => setHasWeightMismatch(e.target.checked)}
                  />
                  <span>{lang === 'vi' ? 'Sai lệch cân nặng ĐVVC (+35đ bằng chứng)' : 'Carrier Weight Mismatch (+35 pts)'}</span>
                </label>
                <button type="submit" className="nm-btn-primary">
                  {lang === 'vi' ? 'Gửi Khiếu Nại & Đóng Băng Ký Quỹ' : 'Open Dispute & Freeze Escrow'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Active & Resolved Dispute Cases List */}
      <div className="nm-dispute-list">
        {disputes.map((d) => {
          const meta = STATUS_META[d.status];
          const isClosed =
            d.status === 'REFUNDED_FULL' || d.status === 'REFUNDED_PARTIAL' || d.status === 'RELEASED_TO_SELLER';
          const noteVal = sellerNotes[d.disputeId] ?? '';
          const cctvVal = sellerCctv[d.disputeId] ?? true;
          const offerP = partialPct[d.disputeId] ?? 40;

          // Transparent arbiter score preview
          const buyerPts = 20 + (d.hasUnboxVideo ? 45 : 0) + (d.hasCarrierWeightMismatch ? 35 : 0) + (d.reason === 'NEVER_DELIVERED' ? 30 : 0);
          const sellerPts = 25 + (d.sellerProvidedPackingCctv ? 45 : 0) + (!d.hasUnboxVideo ? 20 : 0);

          return (
            <article key={d.disputeId} className="nm-dispute-card">
              <div className="nm-dispute-card-head">
                <div>
                  <div className="nm-detail-head-tags">
                    <strong>{d.disputeId}</strong>
                    <span className={meta.cls}>{meta[lang]}</span>
                    {!isClosed && <span className="nm-mini-coral">SLA {d.slaHoursLeft}H</span>}
                  </div>
                  <div className="nm-muted-xs" style={{ marginTop: 4 }}>
                    Đơn <code>{d.subOrderId}</code> · Shop: <strong>{d.shopName}</strong> · Người mua: <strong>{d.buyerName}</strong>
                  </div>
                </div>
                <div className="nm-order-total">
                  <div className="nm-muted-xs">Ký quỹ Escrow</div>
                  <strong>{formatMoney(d.escrowAmountVnd, currency)}</strong>
                </div>
              </div>

              <div className="nm-dispute-body-grid">
                <div>
                  <div className="nm-dispute-label">{lang === 'vi' ? 'Sản phẩm & Khiếu nại người mua' : 'Item & Buyer Claim'}</div>
                  <p className="nm-detail-desc">
                    <strong>{d.productSummary}</strong> — {REASON_LABELS[d.reason][lang]}
                  </p>
                  <p className="nm-claim-quote">“{d.buyerClaimText}”</p>
                  <div className="nm-prod-tags">
                    <span className="nm-mini-emerald">Mã bằng chứng: {d.evidenceCode}</span>
                    {d.hasUnboxVideo && <span className="nm-mini-emerald"><IconCheck size={10} /> Video Unbox (+45đ)</span>}
                    {d.hasCarrierWeightMismatch && <span className="nm-mini-emerald"><IconCheck size={10} /> Lệch cân ĐVVC (+35đ)</span>}
                    {d.sellerProvidedPackingCctv && <span className="nm-mini-coral"><IconCheck size={10} /> CCTV Đóng Gói Shop (+45đ)</span>}
                  </div>
                </div>

                {/* Audit Trail */}
                <div className="nm-audit-box">
                  <div className="nm-dispute-label">{lang === 'vi' ? 'Nhật Ký Kiểm Toán Tranh Chấp (Audit Trail)' : 'Immutable Dispute Audit Trail'}</div>
                  {d.auditTrail.map((ev, i) => (
                    <div key={`${d.disputeId}-ev-${i}`} className="nm-audit-row">
                      <span className={`nm-role-pill role-${ev.actorRole.toLowerCase()}`}>{ev.actorRole}</span>
                      <div>
                        <div className="nm-muted-xs">{ev.timestamp} · <code>{ev.action}</code></div>
                        <div>{ev.note}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Settlement Outcome Banner if Closed */}
              {isClosed && (
                <div className="nm-settled-banner">
                  <strong>{lang === 'vi' ? 'Kết Quả Tất Toán Escrow:' : 'Final Escrow Settlement:'}</strong>{' '}
                  Hoàn Người Mua <strong>{formatMoney(d.finalBuyerRefundVnd, currency)}</strong> · Giải Ngân Shop{' '}
                  <strong>{formatMoney(d.finalSellerPayoutVnd, currency)}</strong>
                  {d.arbiterVerdictNote ? ` — ${d.arbiterVerdictNote}` : ''}
                </div>
              )}

              {/* ROLE-SPECIFIC INTERACTIVE ACTIONS */}
              {!isClosed && activeMode === 'seller' && d.status === 'DISPUTE_OPENED' && (
                <div className="nm-dispute-action-panel">
                  <div className="nm-dispute-label">
                    {lang === 'vi' ? 'Phản Hồi Từ Chủ Gian Hàng (Trong Hạn SLA 48H):' : 'Seller Response Actions (48H SLA):'}
                  </div>
                  <div className="nm-two-col">
                    <input
                      type="text"
                      value={noteVal}
                      onChange={(e) => setSellerNotes((prev) => ({ ...prev, [d.disputeId]: e.target.value }))}
                      className="nm-input"
                      placeholder={lang === 'vi' ? 'Nhập phản hồi & mã clip CCTV đóng gói của Shop...' : 'Enter seller response / CCTV reference...'}
                    />
                    <label className="nm-check-chip">
                      <input
                        type="checkbox"
                        checked={cctvVal}
                        onChange={(e) => setSellerCctv((prev) => ({ ...prev, [d.disputeId]: e.target.checked }))}
                      />
                      <span>{lang === 'vi' ? 'Đính kèm CCTV đóng gói nguyên seal (+45đ)' : 'Attach Packing CCTV (+45 pts)'}</span>
                    </label>
                  </div>
                  <div className="nm-seller-dispute-btns">
                    <button
                      type="button"
                      className="nm-btn-outline-sm"
                      onClick={() =>
                        onSellerRespond(d.disputeId, {
                          decision: 'ACCEPT_FULL_REFUND',
                          providedPackingCctv: false,
                          note: noteVal || 'Shop xác nhận lỗi vận chuyển, đồng ý hoàn 100% tiền ký quỹ.',
                        })
                      }
                    >
                      {lang === 'vi' ? 'Chấp Nhận Hoàn 100%' : 'Accept Full Refund'}
                    </button>
                    <div className="nm-partial-ctrl">
                      <input
                        type="number"
                        min={10}
                        max={90}
                        step={10}
                        value={offerP}
                        onChange={(e) => setPartialPct((prev) => ({ ...prev, [d.disputeId]: Number(e.target.value) }))}
                        className="nm-input-sm"
                        style={{ width: 64 }}
                      />
                      <span>%</span>
                      <button
                        type="button"
                        className="nm-btn-secondary"
                        onClick={() =>
                          onSellerRespond(d.disputeId, {
                            decision: 'OFFER_PARTIAL',
                            proposedPartialRefundVnd: Math.round((d.escrowAmountVnd * offerP) / 100),
                            providedPackingCctv: cctvVal,
                            note: noteVal || `Shop đề xuất hoàn ${offerP}% giữ hàng + tặng phiếu bảo hành đổi mới.`,
                          })
                        }
                      >
                        {lang === 'vi'
                          ? `Đề Xuất Hoàn ${offerP}% (${formatMoney(Math.round((d.escrowAmountVnd * offerP) / 100), currency)})`
                          : `Offer ${offerP}% Refund`}
                      </button>
                    </div>
                    <button
                      type="button"
                      className="nm-btn-primary-sm"
                      onClick={() =>
                        onSellerRespond(d.disputeId, {
                          decision: 'ESCALATE_ARBITER',
                          providedPackingCctv: cctvVal,
                          note: noteVal || 'Shop cung cấp CCTV đóng gói đúng mã SKU nguyên seal, đề nghị Trọng Tài phân xử.',
                        })
                      }
                    >
                      {lang === 'vi' ? 'Kháng Nghị · Đẩy Trọng Tài Sàn' : 'Escalate to Arbiter'}
                    </button>
                  </div>
                </div>
              )}

              {!isClosed && activeMode === 'buyer' && d.status === 'SELLER_RESPONDED' && d.proposedPartialRefundVnd !== null && (
                <div className="nm-dispute-action-panel">
                  <div className="nm-dispute-label">
                    Shop đề xuất hòa giải hoàn <strong>{formatMoney(d.proposedPartialRefundVnd, currency)}</strong> (giữ lại sản phẩm):
                  </div>
                  <div className="nm-seller-dispute-btns">
                    <button
                      type="button"
                      className="nm-btn-primary-sm"
                      onClick={() => onBuyerAcceptPartial(d.disputeId)}
                    >
                      {lang === 'vi' ? 'Đồng Ý Nhận Hoàn Một Phần' : 'Accept Partial Settlement'}
                    </button>
                    <button
                      type="button"
                      className="nm-btn-secondary"
                      onClick={() => onBuyerEscalate(d.disputeId)}
                    >
                      {lang === 'vi' ? 'Từ Chối · Yêu Cầu Trọng Tài Phán Quyết' : 'Reject · Escalate to Arbiter'}
                    </button>
                  </div>
                </div>
              )}

              {!isClosed && activeMode === 'arbiter' && (
                <div className="nm-dispute-action-panel nm-arbiter-panel">
                  <div className="nm-dispute-label">
                    {lang === 'vi'
                      ? `Ma Trận Chấm Điểm Bằng Chứng Trọng Tài: Người Mua ${buyerPts}đ vs Chủ Shop ${sellerPts}đ`
                      : `Arbiter Evidence Matrix: Buyer ${buyerPts} pts vs Seller ${sellerPts} pts`}
                  </div>
                  <button
                    type="button"
                    className="nm-btn-primary"
                    onClick={() => onArbiterVerdict(d.disputeId)}
                  >
                    {lang === 'vi' ? 'Ban Hành Phán Quyết & Chuyển Tiền Escrow Ngay' : 'Issue Final Verdict & Settle Escrow'}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
