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
import { LiveHostStage3D } from './LiveHostStage3D';

const HOST_PITCHES: Record<Model3DKind, { vi: string; en: string }> = {
  headphones: {
    vi: 'Anh chị xem tai nghe NovaPods Titan Đồng Hồng trên bàn Live nhé, chống ồn -48dB pin 65h, còn suất giảm 45% chốt ngay kẻo hết!',
    en: 'Check out the NovaPods ANC Titanium right here on our live desk: -48dB ANC, 65h battery, 45% Flash Sale live!',
  },
  sneaker: {
    vi: 'Đôi AeroStride Carbon X siêu nhẹ 198g tấm sợi carbon bật cực đã, bấm đổi màu 3D ngay dưới góc phải và chốt mã LIVE -250K nhé!',
    en: 'Ultralight 198g AeroStride Carbon X with full carbon plate—switch colorways live and stack -250K voucher!',
  },
  smartwatch: {
    vi: 'Đồng hồ PulseWatch Titanium Ultra kính Sapphire chống nước 10ATM, đo ECG & GPS băng tần kép đang giảm thẳng 2.5 triệu trên Live!',
    en: 'PulseWatch Titanium Ultra with Sapphire glass & dual-band GPS is 42% off exclusively in this Live session!',
  },
  espresso: {
    vi: 'Máy pha Espresso Barista Pro 15-Bar PID giữ nhiệt chuẩn Ý 93°C, tặng kèm tay pha gỗ óc chó và bảo hành Mall 24 tháng!',
    en: 'Barista Pro 15-Bar PID espresso machine holds exact 93°C extraction—includes walnut portafilter & 24m warranty!',
  },
  speaker: {
    vi: 'Loa SonicCube 360° chống nước IP67 công suất 40W RMS bass rung bàn, ghép đôi Stereo cực chất đang mở suất Flash Sale!',
    en: 'SonicCube 360° IP67 waterproof 40W RMS spatial speaker—grab the Flash Sale drop while stock lasts!',
  },
  perfume: {
    vi: 'Nước hoa Lumière de Saigon EDP lưu hương 12 tiếng chai pha lê cắt giác, tặng ngay ống chiết 10ml cho 30 anh chị chốt nhanh nhất!',
    en: 'Lumière de Saigon EDP 12-hour longevity in a faceted crystal flacon—free 10ml travel spray for live buyers!',
  },
};

/* =========================================================================
   1. TIKTOK SHOP LIVE-COMMERCE STUDIO TAB (WITH ANIMATED 3D MC HOST!)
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
  const pitchLine = HOST_PITCHES[activeProduct.model3d][lang];

  return (
    <section className="nm-live-layout">
      {/* Left: 9:16 Vertical Live Stream Powered by Animated 3D MC Host + Live Product Desk */}
      <div className="nm-live-phone-col">
        <div className="nm-live-phone-frame">
          <LiveHostStage3D
            product={activeProduct}
            colorway={activeColorway}
            lang={lang}
            viewerCount={12480 + (hearts % 350)}
            hostPitchLine={pitchLine}
            onSelectColorway={onSelectColorway}
          />
          <div className="nm-live-pinned-bar">
            <div className="nm-live-pinned-info">
              <span className="nm-flash-tag">
                {lang === 'vi' ? 'MC ĐANG GIỚI THIỆU · GIỎ VÀNG' : 'MC SPOTLIGHT · GOLDEN BAG'}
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
                ♥ {(hearts / 1000).toFixed(1)}K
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

      {/* Middle: Live Voucher Drop + Real-Time Flash Sale Ticker + Interactive Live Chat */}
      <div className="nm-live-chat-col">
        <div className="nm-live-voucher-banner">
          <div>
            <div className="nm-tag-live">TIKTOK LIVE EXCLUSIVE · CHỐT TRÊN SÓNG</div>
            <h4>{lang === 'vi' ? 'Mã Độc Quyền Phiên Live Giảm 250K' : 'Live Exclusive 250K Voucher'}</h4>
            <p className="nm-muted-xs">
              {lang === 'vi'
                ? 'Tự động xếp tầng cùng Voucher Shop + Freeship 50K · Bảo vệ Ký Quỹ Escrow 100%'
                : 'Auto-stacks with Shop Voucher + 50K Freeship · 100% Escrow Protected'}
            </p>
          </div>
          <button
            type="button"
            className={`nm-btn-primary-sm ${liveVoucherClaimed ? 'claimed' : ''}`}
            onClick={onClaimLiveVoucher}
          >
            {liveVoucherClaimed
              ? lang === 'vi' ? 'Đã Lưu Mã ✓' : 'Claimed ✓'
              : lang === 'vi' ? 'Lưu Mã -250K' : 'Claim -250K'}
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
            <strong>{lang === 'vi' ? 'Bình Luận Trực Tiếp Với MC Bảo Trâm' : 'Live Stream Chat with MC'}</strong>
            <span className="nm-tag-emerald">Host Auto-Reply · Real-Time</span>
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
                  ? 'Hỏi MC về màu sắc, tồn kho, bảo hành, mã giảm giá...'
                  : 'Ask MC about colors, stock, warranty, or live deals...'
              }
            />
            <button type="submit" className="nm-btn-primary-sm">
              {lang === 'vi' ? 'Gửi' : 'Send'}
            </button>
          </form>
        </div>
      </div>

      {/* Right: Golden Shopping Bag (Pinned Products List) */}
      <div className="nm-live-bag-col">
        <div className="nm-bag-head">
          <h4>{lang === 'vi' ? `Giỏ Hàng Vàng (${pinnedProducts.length} Deal)` : `Golden Bag (${pinnedProducts.length} Deals)`}</h4>
          <span className="nm-muted-xs">
            {lang === 'vi' ? 'Bấm để MC đổi ngay sản phẩm 3D trên bàn Live' : 'Click to have MC present product live'}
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
   2. FULL SELLER MODE WORKSPACE (KÊNH NGƯỜI BÁN ĐA GIAN HÀNG)
   ========================================================================= */
export function SellerCenterView({
  lang,
  currency,
  products,
  orders,
  disputes,
  onRestockSku,
  onAdvanceOrderFulfillment,
  onPublishNewProduct,
  onJumpToDisputes,
}: {
  readonly lang: Lang;
  readonly currency: Currency;
  readonly products: readonly MarketplaceProduct[];
  readonly orders: readonly OrderGroup[];
  readonly disputes: readonly DisputeCase[];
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
  readonly onJumpToDisputes: () => void;
}) {
  const [selectedShopId, setSelectedShopId] = useState(SHOPS[0].id);
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<Exclude<ProductCategory, 'all'>>('electronics');
  const [newPrice, setNewPrice] = useState(1490000);
  const [newStock, setNewStock] = useState(50);
  const [newModel, setNewModel] = useState<Model3DKind>('headphones');

  const shop = SHOPS.find((s) => s.id === selectedShopId) ?? SHOPS[0];
  const shopProducts = useMemo(() => products.filter((p) => p.shopId === shop.id), [products, shop.id]);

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
          <span className="nm-tag-emerald">CHẾ ĐỘ NGƯỜI BÁN (SELLER CENTER)</span>
          <h2>{shop.name}</h2>
          <p className="nm-muted-xs">
            {shop.city} · ★ {shop.rating} · {lang === 'vi' ? 'Phản hồi' : 'Response'} {shop.responseRate}% ·{' '}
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
          <span>{lang === 'vi' ? 'Đơn Hàng Cần Xử Lý' : 'Sub-Orders Queue'}</span>
          <strong>{shopSubOrders.length}</strong>
          <small className="nm-muted-xs">SLA Đóng Gói &lt; 2H</small>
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
                        <span className="nm-muted-xs">Đã giao xong ✓</span>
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
            {sim.zeroOversellVerified ? 'ZERO OVERSELL VERIFIED ✓' : 'VIOLATION'}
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
