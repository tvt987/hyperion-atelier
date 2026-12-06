import { useMemo, useState } from 'react';
import { SHOPS } from '../engine/catalogData';
import {
  formatMoney,
  getDiscountPercent,
  runFlashSaleConcurrencySim,
} from '../engine/marketplaceEngine';
import type {
  Currency,
  DisputeCase,
  Lang,
  LiveChatMessage,
  LiveTrafficEvent,
  MarketplaceProduct,
  Model3DKind,
  OrderGroup,
  ProductCategory,
  ProductColorway,
} from '../engine/types';
import type { DanmakuItem } from '../engines/danmakuEngine';
import type { LiveShowBeatId } from '../engines/liveShowDirector';
import type {
  FlashSaleCampaignDraft,
  FlashSaleCampaignRecord,
} from '../engines/v5CommerceEngine';
import { LiveHostStage3D } from './LiveHostStage3D';
import { IconBolt, IconCheck, IconHeart, IconStar } from './StudioIcons';

/* =========================================================================
   1. TIKTOK SHOP LIVE-COMMERCE STUDIO TAB (WITH ANIMATED 3D MC HOST v5.0!)
   ========================================================================= */
export function TikTokLiveStudio({
  lang,
  currency,
  products,
  activeProduct,
  activeColorway,
  chatMessages,
  liveTrafficEvents,
  claimedVouchers,
  activeBeat,
  autoCycle,
  pickupTriggerSeq,
  danmakuItems,
  danmakuEnabled,
  soundEnabled,
  activeCampaigns,
  onSelectBeat,
  onToggleAutoCycle,
  onToggleDanmaku,
  onToggleSound,
  onSelectProduct,
  onSelectColorway,
  onSendChat,
  onQuickBuy,
  onClaimLiveVoucher,
}: {
  readonly lang: Lang;
  readonly currency: Currency;
  readonly products: readonly MarketplaceProduct[];
  readonly activeProduct: MarketplaceProduct;
  readonly activeColorway: ProductColorway;
  readonly chatMessages: readonly LiveChatMessage[];
  readonly liveTrafficEvents: readonly LiveTrafficEvent[];
  readonly claimedVouchers: ReadonlySet<string>;
  readonly activeBeat: LiveShowBeatId;
  readonly autoCycle: boolean;
  readonly pickupTriggerSeq: number;
  readonly danmakuItems: readonly DanmakuItem[];
  readonly danmakuEnabled: boolean;
  readonly soundEnabled: boolean;
  readonly activeCampaigns: readonly FlashSaleCampaignRecord[];
  readonly onSelectBeat: (beat: LiveShowBeatId) => void;
  readonly onToggleAutoCycle: () => void;
  readonly onToggleDanmaku: () => void;
  readonly onToggleSound: () => void;
  readonly onSelectProduct: (p: MarketplaceProduct) => void;
  readonly onSelectColorway: (cw: ProductColorway) => void;
  readonly onSendChat: (text: string) => void;
  readonly onQuickBuy: (p: MarketplaceProduct) => void;
  readonly onClaimLiveVoucher: () => void;
}) {
  const [draftMsg, setDraftMsg] = useState('');
  const [hearts, setHearts] = useState(48290);

  const pinnedProducts = useMemo(() => products.filter((p) => p.livePinned), [products]);
  const liveVoucherClaimed = claimedVouchers.has('NOVA-LIVE-250K');

  return (
    <section className="nm-live-layout">
      {/* Left: 9:16 Vertical Live Stream Powered by Animated 3D MC Host + Pickup Choreography */}
      <div className="nm-live-phone-col">
        <div className="nm-live-phone-frame">
          <LiveHostStage3D
            product={activeProduct}
            colorway={activeColorway}
            lang={lang}
            variant="vertical"
            viewerCount={12480 + (hearts % 350)}
            activeBeat={activeBeat}
            autoCycle={autoCycle}
            pickupTriggerSeq={pickupTriggerSeq}
            danmakuItems={danmakuItems}
            danmakuEnabled={danmakuEnabled}
            soundEnabled={soundEnabled}
            onSelectBeat={onSelectBeat}
            onToggleAutoCycle={onToggleAutoCycle}
            onToggleDanmaku={onToggleDanmaku}
            onToggleSound={onToggleSound}
            onSelectColorway={onSelectColorway}
          />
          <div className="nm-live-pinned-bar">
            <div className="nm-live-pinned-info">
              <span className="nm-flash-tag">
                {lang === 'vi' ? 'MC ĐANG NÂNG TRÌNH CHIẾU · GIỎ VÀNG' : 'MC SPOTLIGHT · GOLDEN BAG'}
              </span>
              <strong>{activeProduct.shortName[lang]}</strong>
              <span className="nm-live-price">{formatMoney(activeProduct.priceVnd, currency)}</span>
            </div>
            <div className="nm-live-pinned-btns">
              <button
                type="button"
                className="nm-heart-btn"
                onClick={() => setHearts((h) => h + 1)}
              >
                <IconHeart size={12} /> {(hearts / 1000).toFixed(1)}K
              </button>
              <button
                type="button"
                className="nm-btn-live-buy"
                onClick={() => onQuickBuy(activeProduct)}
              >
                {lang === 'vi' ? 'Chốt Đơn Ngay' : 'Buy Live'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Middle: Active Seller Live Campaigns + Voucher Drop + Real-Time Ticker + Interactive Live Chat */}
      <div className="nm-live-chat-col">
        {activeCampaigns.length > 0 && (
          <div className="nm-live-campaign-strip" data-testid="live-campaign-alert">
            <span className="nm-tag-live">
              <IconBolt size={11} /> SELLER LIVE DROP
            </span>
            <span className="nm-race-text">
              <strong>{activeCampaigns[0].title}</strong> · {formatMoney(activeCampaigns[0].flashPriceVnd, currency)} (-
              {activeCampaigns[0].discountPercent}% · {activeCampaigns[0].stockCap} {lang === 'vi' ? 'suất' : 'slots'})
            </span>
            <span className="nm-tag-emerald">{activeCampaigns[0].campaignId}</span>
          </div>
        )}

        <div className="nm-live-voucher-banner">
          <div>
            <div className="nm-tag-live">TIKTOK LIVE EXCLUSIVE · CHỐT TRÊN SÓNG</div>
            <h4>{lang === 'vi' ? 'Mã Độc Quyền Phiên Live Giảm 250K' : 'Live Exclusive 250K Voucher'}</h4>
            <p className="nm-muted-xs">
              {lang === 'vi'
                ? 'Xếp tầng Voucher Shop -10% + Platform FreeShip -35K + NovaXu · Bảo vệ Escrow 100%'
                : 'Stacks with Shop -10% + Platform FreeShip -35K + Loyalty Coins · 100% Escrow Protected'}
            </p>
          </div>
          <button
            type="button"
            className={`nm-btn-primary-sm ${liveVoucherClaimed ? 'claimed' : ''}`}
            onClick={onClaimLiveVoucher}
          >
            {liveVoucherClaimed ? (
              <>
                <IconCheck size={11} /> {lang === 'vi' ? 'Đã Lưu Mã' : 'Claimed'}
              </>
            ) : lang === 'vi' ? (
              'Lưu Mã -250K'
            ) : (
              'Claim -250K'
            )}
          </button>
        </div>

        {/* Real-time Flash Sale Race Ticker */}
        {liveTrafficEvents.length > 0 && (
          <div className="nm-live-race-ticker">
            <span className="nm-flash-tag">REAL-TIME FLASH RACE</span>
            <span className="nm-race-text">{liveTrafficEvents[0].text}</span>
            <span className={liveTrafficEvents[0].status === 200 ? 'nm-tag-emerald' : 'nm-flash-tag'}>
              HTTP {liveTrafficEvents[0].status}
            </span>
          </div>
        )}

        <div className="nm-chat-box">
          <div className="nm-chat-head">
            <strong>{lang === 'vi' ? 'Bình Luận Trực Tiếp & Danmaku Với MC Bảo Trâm' : 'Live Stream Chat & Danmaku'}</strong>
            <span className="nm-tag-emerald">Instant Danmaku Sync</span>
          </div>
          <div className="nm-chat-feed">
            {chatMessages.map((m) => (
              <div key={m.id} className={`nm-chat-msg role-${m.role}`}>
                <span className="nm-chat-user">{m.user}</span>
                <span className="nm-chat-time">{m.timestamp}</span>
                <p>{m.text}</p>
              </div>
            ))}
          </div>
          <form
            className="nm-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draftMsg.trim()) return;
              onSendChat(draftMsg.trim());
              setDraftMsg('');
            }}
          >
            <input
              type="text"
              value={draftMsg}
              onChange={(e) => setDraftMsg(e.target.value)}
              className="nm-input"
              placeholder={
                lang === 'vi'
                  ? 'Nhắn lên sóng Danmaku & hỏi MC về màu sắc, tồn kho, mã giảm giá...'
                  : 'Post to Live Danmaku & ask MC about stock, colors, or vouchers...'
              }
            />
            <button type="submit" className="nm-btn-primary-sm">
              {lang === 'vi' ? 'Gửi Live' : 'Send Live'}
            </button>
          </form>
        </div>
      </div>

      {/* Right: Golden Shopping Bag (Pinned Products List) */}
      <div className="nm-live-bag-col">
        <div className="nm-bag-head">
          <h4>{lang === 'vi' ? `Giỏ Hàng Vàng (${pinnedProducts.length} Deal)` : `Golden Bag (${pinnedProducts.length} Deals)`}</h4>
          <span className="nm-muted-xs">
            {lang === 'vi' ? 'Bấm SKU để MC Bảo Trâm quay sang bệ & nâng trình chiếu 3D!' : 'Click any SKU for MC product-pickup choreography!'}
          </span>
        </div>
        <div className="nm-bag-list">
          {pinnedProducts.map((p, idx) => {
            const disc = getDiscountPercent(p.priceVnd, p.originalPriceVnd);
            const active = p.id === activeProduct.id;
            const rem = Math.max(0, p.flashSaleQuota - p.flashSaleSold);
            return (
              <div key={p.id} className={`nm-bag-item ${active ? 'active' : ''}`} onClick={() => onSelectProduct(p)}>
                <div className="nm-bag-num">#{idx + 1}</div>
                <div className="nm-bag-body">
                  <div className="nm-bag-title">{p.shortName[lang]}</div>
                  <div className="nm-bag-price">
                    <strong>{formatMoney(p.priceVnd, currency)}</strong>
                    <span className="nm-flash-tag">-{disc}%</span>
                    <span className="nm-muted-xs">
                      {lang === 'vi' ? `Còn ${rem} suất` : `${rem} left`}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="nm-btn-primary-sm"
                  disabled={rem === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickBuy(p);
                  }}
                >
                  {lang === 'vi' ? 'Mua' : 'Buy'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* =========================================================================
   2. FULL SELLER MODE WORKSPACE (KÊNH NGƯỜI BÁN + FLASH SALE CAMPAIGN CREATOR)
   ========================================================================= */
export function SellerCenterView({
  lang,
  currency,
  products,
  orders,
  disputes,
  activeCampaigns,
  onRestockSku,
  onAdvanceOrderFulfillment,
  onPublishNewProduct,
  onLaunchFlashSaleCampaign,
  onWatchLiveBroadcast,
  onJumpToDisputes,
}: {
  readonly lang: Lang;
  readonly currency: Currency;
  readonly products: readonly MarketplaceProduct[];
  readonly orders: readonly OrderGroup[];
  readonly disputes: readonly DisputeCase[];
  readonly activeCampaigns: readonly FlashSaleCampaignRecord[];
  readonly onRestockSku: (productId: string, addStock: number, addQuota: number) => void;
  readonly onAdvanceOrderFulfillment: (orderGroupId: string, subOrderId: string) => void;
  readonly onPublishNewProduct: (draft: {
    shopId: string;
    nameVi: string;
    category: Exclude<ProductCategory, 'all'>;
    priceVnd: number;
    originalPriceVnd: number;
    stock: number;
    model3d: Model3DKind;
  }) => void;
  readonly onLaunchFlashSaleCampaign: (draft: FlashSaleCampaignDraft) => void;
  readonly onWatchLiveBroadcast: () => void;
  readonly onJumpToDisputes: () => void;
}) {
  const [selectedShopId, setSelectedShopId] = useState(SHOPS[0].id);
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<Exclude<ProductCategory, 'all'>>('electronics');
  const [newPrice, setNewPrice] = useState(1490000);
  const [newStock, setNewStock] = useState(50);
  const [newModel, setNewModel] = useState<Model3DKind>('headphones');

  // v5.0 Seller Flash-Sale Campaign Creator form state
  const [campSkuId, setCampSkuId] = useState(products[0]?.id ?? 'novapods-anc');
  const [campDiscountPct, setCampDiscountPct] = useState(50);
  const [campStockCap, setCampStockCap] = useState(35);
  const [campDurationMin, setCampDurationMin] = useState(30);
  const [campTitle, setCampTitle] = useState('');

  const shop = SHOPS.find((s) => s.id === selectedShopId) ?? SHOPS[0];
  const shopProducts = useMemo(() => products.filter((p) => p.shopId === shop.id), [products, shop.id]);
  const selectedCampSku = useMemo(
    () => products.find((p) => p.id === campSkuId) ?? products[0],
    [products, campSkuId],
  );
  const previewBaseOrig = selectedCampSku
    ? Math.max(selectedCampSku.originalPriceVnd, selectedCampSku.priceVnd)
    : 0;
  const previewFlashPrice = Math.max(
    50_000,
    Math.round(((previewBaseOrig * (100 - campDiscountPct)) / 100) / 1000) * 1000,
  );

  const shopSubOrders = useMemo(
    () =>
      orders.flatMap((o) =>
        o.subOrders
          .filter((s) => s.shopId === shop.id)
          .map((sub) => ({ orderGroupId: o.orderGroupId, customerName: o.customerName, address: o.address, sub })),
      ),
    [orders, shop.id],
  );

  const shopOpenDisputes = useMemo(
    () =>
      disputes.filter(
        (d) =>
          d.shopId === shop.id &&
          (d.status === 'DISPUTE_OPENED' || d.status === 'SELLER_RESPONDED' || d.status === 'ESCALATED_ARBITER'),
      ),
    [disputes, shop.id],
  );

  const escrowHeldVnd = shopSubOrders
    .filter((x) => x.sub.escrowStatus === 'HELD_IN_ESCROW' || x.sub.escrowStatus === 'DISPUTE_OPENED')
    .reduce((s, x) => s + x.sub.payableVnd, 0);

  const releasedRevenueVnd =
    shopProducts.reduce((sum, p) => sum + p.priceVnd * Math.min(80, Math.round(p.soldCount * 0.03)), 0) +
    shopSubOrders.filter((x) => x.sub.escrowStatus === 'RELEASED_TO_SELLER').reduce((s, x) => s + x.sub.payableVnd, 0);

  return (
    <section className="nm-panel-stack">
      <div className="nm-seller-header nm-seller-mode-banner">
        <div>
          <span className="nm-tag-emerald">CHẾ ĐỘ NGƯỜI BÁN (SELLER CENTER v5.0)</span>
          <h2>{shop.name}</h2>
          <p className="nm-muted-xs">
            {shop.city} · <IconStar size={11} /> {shop.rating} · {lang === 'vi' ? 'Phản hồi' : 'Response'} {shop.responseRate}% ·{' '}
            {(shop.followers / 1000).toFixed(1)}K followers
          </p>
        </div>
        <div className="nm-shop-switcher">
          {SHOPS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`nm-var-pill ${s.id === shop.id ? 'active' : ''}`}
              onClick={() => setSelectedShopId(s.id)}
            >
              {s.name.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <div className="nm-kpi-row">
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Doanh Thu Đã Giải Ngân' : 'Released Shop Revenue'}</span>
          <strong className="nm-save-line">{formatMoney(releasedRevenueVnd, currency)}</strong>
          <small className="nm-muted-xs">Đã về Ví Doanh Nghiệp Shop</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Tiền Đang Giữ Ký Quỹ Escrow' : 'Pending Escrow Funds'}</span>
          <strong style={{ color: '#D97706' }}>{formatMoney(escrowHeldVnd, currency)}</strong>
          <small className="nm-muted-xs">Chờ người mua xác nhận nhận hàng</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Chiến Dịch Live Đang Chạy' : 'Live Flash Campaigns'}</span>
          <strong style={{ color: '#EE4D2D' }}>{activeCampaigns.length}</strong>
          <button type="button" className="nm-link-btn" style={{ textAlign: 'left', padding: 0 }} onClick={onWatchLiveBroadcast}>
            {lang === 'vi' ? 'Xem trên sóng MC Live →' : 'Watch Live Broadcast →'}
          </button>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Khiếu Nại / Tranh Chấp Mở' : 'Open Disputes'}</span>
          <strong style={{ color: shopOpenDisputes.length > 0 ? '#EE4D2D' : '#059669' }}>
            {shopOpenDisputes.length}
          </strong>
          <button type="button" className="nm-link-btn" style={{ textAlign: 'left', padding: 0 }} onClick={onJumpToDisputes}>
            {lang === 'vi' ? 'Xử lý tranh chấp ngay →' : 'Resolve disputes →'}
          </button>
        </div>
      </div>

      {/* V5.0 FEATURE C: INTERACTIVE SELLER FLASH-SALE CAMPAIGN CREATOR */}
      <div className="nm-table-card nm-campaign-creator-card" data-testid="seller-flash-campaign-creator">
        <div className="nm-campaign-head">
          <div>
            <span className="nm-tag-live">
              <IconBolt size={11} /> LIVE BROADCAST INJECTION
            </span>
            <h4>
              {lang === 'vi'
                ? 'Tạo Chiến Dịch Flash Sale Mới (Phát Sóng Trực Tiếp Tới MC Bảo Trâm)'
                : 'Create Flash Sale Campaign (Push LIVE to Buyer Broadcast Stream)'}
            </h4>
          </div>
          <button type="button" className="nm-btn-outline-sm" onClick={onWatchLiveBroadcast}>
            {lang === 'vi' ? 'Mở Sóng Live Ngay' : 'Open Buyer Live Stream'}
          </button>
        </div>

        <form
          className="nm-campaign-form"
          onSubmit={(e) => {
            e.preventDefault();
            onLaunchFlashSaleCampaign({
              productId: campSkuId,
              discountPercent: campDiscountPct,
              stockCap: campStockCap,
              durationMinutes: campDurationMin,
              campaignTitle: campTitle.trim() || undefined,
            });
            setCampTitle('');
          }}
        >
          <div className="nm-field-group">
            <label>{lang === 'vi' ? 'Chọn SKU chạy Flash Sale' : 'Target SKU'}</label>
            <select
              value={campSkuId}
              onChange={(e) => setCampSkuId(e.target.value)}
              className="nm-input"
              data-testid="campaign-sku-select"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shortName[lang]} ({formatMoney(p.priceVnd, currency)})
                </option>
              ))}
            </select>
          </div>

          <div className="nm-field-group">
            <label>
              {lang === 'vi' ? `Mức giảm giá: -${campDiscountPct}%` : `Discount: -${campDiscountPct}%`}
            </label>
            <input
              type="range"
              min={10}
              max={70}
              step={5}
              value={campDiscountPct}
              onChange={(e) => setCampDiscountPct(Number(e.target.value))}
            />
            <span className="nm-muted-xs">
              {lang === 'vi' ? 'Giá Live mới:' : 'Live Flash Price:'}{' '}
              <strong style={{ color: '#EE4D2D' }}>{formatMoney(previewFlashPrice, currency)}</strong>
            </span>
          </div>

          <div className="nm-field-group">
            <label>{lang === 'vi' ? 'Giới hạn suất (Stock Cap)' : 'Stock Cap (Units)'}</label>
            <input
              type="number"
              min={5}
              max={200}
              value={campStockCap}
              onChange={(e) => setCampStockCap(Number(e.target.value))}
              className="nm-input"
            />
          </div>

          <div className="nm-field-group">
            <label>{lang === 'vi' ? 'Thời lượng sóng' : 'Duration'}</label>
            <select
              value={campDurationMin}
              onChange={(e) => setCampDurationMin(Number(e.target.value))}
              className="nm-input"
            >
              <option value={1}>{lang === 'vi' ? '99 giây Blitz Drop' : '99s Blitz Drop'}</option>
              <option value={15}>{lang === 'vi' ? '15 phút Flash' : '15 min Flash'}</option>
              <option value={30}>{lang === 'vi' ? '30 phút Mega Live' : '30 min Mega Live'}</option>
              <option value={60}>{lang === 'vi' ? '60 phút Giờ Vàng' : '60 min Prime'}</option>
              <option value={120}>{lang === 'vi' ? '120 phút Đêm Săn Deal' : '120 min Marathon'}</option>
            </select>
          </div>

          <div className="nm-field-group nm-campaign-title-col">
            <label>{lang === 'vi' ? 'Tiêu đề chiến dịch (tùy chọn)' : 'Campaign Title (optional)'}</label>
            <input
              type="text"
              value={campTitle}
              onChange={(e) => setCampTitle(e.target.value)}
              className="nm-input"
              placeholder={lang === 'vi' ? 'VD: Sốc Giờ Vàng -50% Độc Quyền Live!' : 'e.g. Prime Hour -50% Live Drop!'}
            />
          </div>

          <div className="nm-campaign-submit-wrap">
            <button type="submit" className="nm-btn-live-buy" data-testid="launch-flash-campaign-btn">
              <IconBolt size={13} />{' '}
              {lang === 'vi' ? 'Phát Sóng Flash Sale Lên Live Ngay' : 'Launch LIVE Flash Campaign'}
            </button>
          </div>
        </form>

        {activeCampaigns.length > 0 && (
          <div className="nm-campaign-list">
            {activeCampaigns.map((c) => (
              <div key={c.campaignId} className="nm-campaign-pill">
                <span className="nm-tag-live">{c.campaignId}</span>
                <strong>{c.title}</strong>
                <span>
                  {formatMoney(c.flashPriceVnd, currency)} (-{c.discountPercent}%) · {c.stockCap}{' '}
                  {lang === 'vi' ? 'suất' : 'units'} · RowVersion v{c.rowVersion}
                </span>
                <span className="nm-tag-emerald">LIVE ON AIR</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 1. LIVE FULFILLMENT ORDER QUEUE FOR THIS SHOP */}
      <div className="nm-table-card">
        <h4>{lang === 'vi' ? 'Xử Lý Đơn Hàng Khách Đặt (Cập Nhật Trực Tiếp Về Phía Người Mua)' : 'Live Customer Sub-Order Fulfillment Queue'}</h4>
        {shopSubOrders.length === 0 ? (
          <p className="nm-muted-xs">
            {lang === 'vi'
              ? 'Shop này chưa có đơn mới. Chuyển sang Chế độ Người Mua đặt hàng từ shop này để xem đơn đổ về ngay lập tức!'
              : 'No orders yet for this shop. Place an order in Buyer Mode to watch it appear here live!'}
          </p>
        ) : (
          <div className="nm-table-wrap">
            <table className="nm-table">
              <thead>
                <tr>
                  <th>Mã Đơn Con</th>
                  <th>Khách Hàng</th>
                  <th>Sản Phẩm</th>
                  <th>Giá Trị Escrow</th>
                  <th>Trạng Thái</th>
                  <th>Xử Lý Giao Vận</th>
                </tr>
              </thead>
              <tbody>
                {shopSubOrders.map(({ orderGroupId, customerName, sub }) => (
                  <tr key={sub.subOrderId}>
                    <td>
                      <code>{sub.subOrderId}</code>
                      <div className="nm-muted-xs">{sub.trackingCode}</div>
                    </td>
                    <td>{customerName}</td>
                    <td>{sub.items.map((x) => `${x.name[lang]} ×${x.quantity}`).join(', ')}</td>
                    <td><strong>{formatMoney(sub.payableVnd, currency)}</strong></td>
                    <td>
                      <span className={sub.escrowStatus === 'DISPUTE_OPENED' ? 'nm-flash-tag' : 'nm-tag-emerald'}>
                        {sub.escrowStatus} · B{sub.stage}/4
                      </span>
                    </td>
                    <td>
                      {sub.stage < 4 ? (
                        <button
                          type="button"
                          className="nm-btn-primary-sm"
                          onClick={() => onAdvanceOrderFulfillment(orderGroupId, sub.subOrderId)}
                        >
                          {sub.stage === 0
                            ? 'Xác Nhận Đơn'
                            : sub.stage === 1
                              ? 'Đóng Gói & Giao ĐVVC'
                              : sub.stage === 2
                                ? 'Đang Giao Khách'
                                : 'Báo Giao Thành Công'}
                        </button>
                      ) : (
                        <span className="nm-muted-xs">
                          <IconCheck size={11} /> Đã giao xong
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. PUBLISH NEW PRODUCT LIVE TO BUYER MARKETPLACE */}
      <div className="nm-table-card">
        <h4>{lang === 'vi' ? 'Đăng Bán Sản Phẩm Mới Lên Sàn (Xuất Hiện Ngay Bên Chế Độ Người Mua)' : 'Publish New SKU Directly to Marketplace'}</h4>
        <form
          className="nm-publish-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (newName.trim().length < 3) return;
            onPublishNewProduct({
              shopId: shop.id,
              nameVi: newName.trim(),
              category: newCat,
              priceVnd: Math.max(100_000, newPrice),
              originalPriceVnd: Math.round(Math.max(100_000, newPrice) * 1.4),
              stock: Math.max(5, newStock),
              model3d: newModel,
            });
            setNewName('');
          }}
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="nm-input nm-grow"
            placeholder={lang === 'vi' ? 'Tên sản phẩm mới (VD: Tai Nghe Gaming NovaPro 7.1)...' : 'New product name...'}
            required
          />
          <select value={newCat} onChange={(e) => setNewCat(e.target.value as Exclude<ProductCategory, 'all'>)} className="nm-select-sm">
            <option value="electronics">Điện Tử</option>
            <option value="fashion">Thời Trang</option>
            <option value="home">Gia Dụng</option>
            <option value="beauty">Làm Đẹp</option>
            <option value="sports">Thể Thao</option>
            <option value="accessories">Phụ Kiện</option>
          </select>
          <select value={newModel} onChange={(e) => setNewModel(e.target.value as Model3DKind)} className="nm-select-sm">
            <option value="headphones">Mẫu 3D Tai Nghe</option>
            <option value="sneaker">Mẫu 3D Giày</option>
            <option value="smartwatch">Mẫu 3D Đồng Hồ</option>
            <option value="espresso">Mẫu 3D Espresso</option>
            <option value="speaker">Mẫu 3D Loa</option>
            <option value="perfume">Mẫu 3D Nước Hoa</option>
          </select>
          <input
            type="number"
            min={100000}
            step={50000}
            value={newPrice}
            onChange={(e) => setNewPrice(Number(e.target.value))}
            className="nm-input-sm"
            style={{ width: 120 }}
            aria-label="Price VND"
          />
          <input
            type="number"
            min={5}
            max={500}
            value={newStock}
            onChange={(e) => setNewStock(Number(e.target.value))}
            className="nm-input-sm"
            style={{ width: 76 }}
            aria-label="Initial Stock"
          />
          <button type="submit" className="nm-btn-primary-sm">
            {lang === 'vi' ? '+ Đăng Bán Ngay' : '+ Publish SKU'}
          </button>
        </form>
      </div>

      {/* 3. LIVE INVENTORY & FLASH SALE LAUNCHER */}
      <div className="nm-table-card">
        <h4>{lang === 'vi' ? 'Quản Lý Tồn Kho & Mở Suất Flash Sale Real-Time' : 'Live SKU Inventory & Flash Sale Campaign Control'}</h4>
        <div className="nm-table-wrap">
          <table className="nm-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>{lang === 'vi' ? 'Giá Bán' : 'Price'}</th>
                <th>{lang === 'vi' ? 'Tồn Kho' : 'Stock'}</th>
                <th>Flash Sale</th>
                <th>RowVersion</th>
                <th>{lang === 'vi' ? 'Thao Tác Nhanh' : 'Quick Ops'}</th>
              </tr>
            </thead>
            <tbody>
              {shopProducts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.shortName[lang]}</strong>
                    <div className="nm-muted-xs">Đã bán {p.soldCount.toLocaleString('vi-VN')}</div>
                  </td>
                  <td><strong>{formatMoney(p.priceVnd, currency)}</strong></td>
                  <td>{p.stock}</td>
                  <td>
                    {p.isFlashSale ? (
                      <span className="nm-flash-tag">{p.flashSaleSold}/{p.flashSaleQuota}</span>
                    ) : (
                      <span className="nm-muted-xs">—</span>
                    )}
                  </td>
                  <td><code>v{p.rowVersion}</code></td>
                  <td className="nm-ops-cell">
                    <button
                      type="button"
                      className="nm-btn-outline-sm"
                      onClick={() => onRestockSku(p.id, 25, 0)}
                    >
                      +25 {lang === 'vi' ? 'Kho' : 'Stock'}
                    </button>
                    <button
                      type="button"
                      className="nm-btn-primary-sm"
                      onClick={() => onRestockSku(p.id, 20, 30)}
                    >
                      +30 Flash Sale
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* =========================================================================
   3. 5,000+ RPS CONCURRENCY & ANTI-DOUBLE-SPEND LAB (.NET 10 + REDIS PATTERN)
   ========================================================================= */
export function ConcurrencyLabView({
  lang,
  products,
}: {
  readonly lang: Lang;
  readonly products: readonly MarketplaceProduct[];
}) {
  const [productId, setProductId] = useState(products[0]?.id ?? 'novapods-anc');
  const [quota, setQuota] = useState(20);
  const [buyers, setBuyers] = useState(500);
  const [dupPct, setDupPct] = useState(25);

  const sim = useMemo(
    () =>
      runFlashSaleConcurrencySim({
        productId,
        quota,
        concurrentBuyers: buyers,
        duplicateRatio: dupPct / 100,
      }),
    [productId, quota, buyers, dupPct],
  );

  return (
    <section className="nm-panel-stack">
      <div className="nm-seller-header">
        <div>
          <span className="nm-tag-emerald">.NET 10 + REDIS OPTIMISTIC LOCK · 5,000+ RPS</span>
          <h2>
            {lang === 'vi'
              ? 'Phòng Lab Mô Phỏng Chống Quá Tải Flash Sale & Tiêu Đúp Voucher (409 Conflict)'
              : 'Flash Sale Concurrency & Anti-Double-Spend Voucher Lab (HTTP 409)'}
          </h2>
          <p className="nm-muted-xs">
            {lang === 'vi'
              ? 'Tái hiện kiến trúc chịu tải thực chiến: khóa lạc quan RowVersion + Idempotency-Key đảm bảo Sold <= Quota tuyệt đối.'
              : 'Real-world retail concurrency architecture: RowVersion optimistic locking + Idempotency-Key guaranteeing zero oversell.'}
          </p>
        </div>
      </div>

      <div className="nm-sim-controls">
        <div className="nm-sim-field">
          <label>Flash Sale SKU</label>
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className="nm-input">
            {products.slice(0, 6).map((p) => (
              <option key={p.id} value={p.id}>{p.shortName[lang]}</option>
            ))}
          </select>
        </div>
        <div className="nm-sim-field">
          <label>{lang === 'vi' ? `Suất Flash Sale (Quota): ${quota}` : `Flash Quota: ${quota}`}</label>
          <input type="range" min={5} max={100} value={quota} onChange={(e) => setQuota(Number(e.target.value))} />
        </div>
        <div className="nm-sim-field">
          <label>{lang === 'vi' ? `Lượt Tranh Mua Đồng Thời: ${buyers}` : `Concurrent Buyers: ${buyers}`}</label>
          <input type="range" min={50} max={1500} step={50} value={buyers} onChange={(e) => setBuyers(Number(e.target.value))} />
        </div>
        <div className="nm-sim-field">
          <label>{lang === 'vi' ? `Tỷ Lệ Spam/Double-Submit: ${dupPct}%` : `Duplicate Key Attacks: ${dupPct}%`}</label>
          <input type="range" min={0} max={60} step={5} value={dupPct} onChange={(e) => setDupPct(Number(e.target.value))} />
        </div>
      </div>

      <div className="nm-kpi-row">
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Đơn Khớp Thành Công (200 OK)' : 'Accepted Orders (200 OK)'}</span>
          <strong className="nm-save-line">{sim.acceptedOrders} / {sim.quota}</strong>
          <small className="nm-tag-emerald">
            {sim.zeroOversellVerified ? (
              <>
                <IconCheck size={10} /> ZERO OVERSELL VERIFIED
              </>
            ) : (
              'VIOLATION'
            )}
          </small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Chặn Hết Suất (409 Lock)' : 'Quota Blocked (409)'}</span>
          <strong>{sim.rejectedConflict409}</strong>
          <small className="nm-muted-xs">Atomic RowVersion Guard</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Chặn Tiêu Đúp Mã (409 Idem)' : 'Double-Spend Blocked (409)'}</span>
          <strong style={{ color: '#EE4D2D' }}>{sim.rejectedDuplicateKey409}</strong>
          <small className="nm-muted-xs">Idempotency-Key Shield</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Thông Lượng & Độ Trễ' : 'Throughput & Latency'}</span>
          <strong>{sim.throughputRps.toLocaleString('en-US')} RPS</strong>
          <small className="nm-muted-xs">p50 {sim.p50Ms}ms · p99 {sim.p99Ms}ms</small>
        </div>
      </div>

      <div className="nm-table-card">
        <h4>{lang === 'vi' ? 'Nhật Ký Khóa Đồng Thời (Sample Trace Log)' : 'Atomic Concurrency Trace Log'}</h4>
        <div className="nm-table-wrap">
          <table className="nm-table">
            <thead>
              <tr>
                <th>Request</th>
                <th>Idempotency-Key</th>
                <th>HTTP Status</th>
                <th>Decision</th>
                <th>Latency</th>
              </tr>
            </thead>
            <tbody>
              {sim.sampleLog.map((row) => (
                <tr key={row.reqId}>
                  <td><code>{row.reqId}</code></td>
                  <td><code>{row.key}</code></td>
                  <td>
                    <span className={row.status === 200 ? 'nm-tag-emerald' : 'nm-flash-tag'}>
                      {row.status} {row.status === 200 ? 'OK' : 'CONFLICT'}
                    </span>
                  </td>
                  <td><code>{row.reason}</code></td>
                  <td>{row.latencyMs} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
