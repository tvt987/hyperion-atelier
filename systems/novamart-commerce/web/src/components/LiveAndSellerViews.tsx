import { useMemo, useState } from 'react';
import { SHOPS } from '../engine/catalogData';
import {
  formatMoney,
  getDiscountPercent,
  runFlashSaleConcurrencySim,
} from '../engine/marketplaceEngine';
import type {
  Currency,
  Lang,
  LiveChatMessage,
  MarketplaceProduct,
  OrderGroup,
  ProductColorway,
} from '../engine/types';
import { ProductStage3D, type LightingPreset } from './ProductStage3D';

/* =========================================================================
   1. TIKTOK SHOP LIVE-COMMERCE STUDIO TAB
   ========================================================================= */
export function TikTokLiveStudio({
  lang,
  currency,
  products,
  activeProduct,
  activeColorway,
  chatMessages,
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
  readonly claimedVouchers: ReadonlySet<string>;
  readonly onSelectProduct: (p: MarketplaceProduct) => void;
  readonly onSelectColorway: (cw: ProductColorway) => void;
  readonly onSendChat: (text: string) => void;
  readonly onQuickBuy: (p: MarketplaceProduct) => void;
  readonly onClaimLiveVoucher: () => void;
}) {
  const [draftMsg, setDraftMsg] = useState('');
  const [hearts, setHearts] = useState(48290);
  const [lighting, setLighting] = useState<LightingPreset>('neon-live');
  const [exploded, setExploded] = useState(false);

  const pinnedProducts = useMemo(() => products.filter((p) => p.livePinned), [products]);
  const liveVoucherClaimed = claimedVouchers.has('NOVA-LIVE-250K');

  return (
    <section className="nm-live-layout">
      {/* Left: 9:16 Vertical Live Stream Powered by Real 3D PBR Product Stage */}
      <div className="nm-live-phone-col">
        <div className="nm-live-phone-frame">
          <ProductStage3D
            product={activeProduct}
            colorway={activeColorway}
            lang={lang}
            exploded={exploded}
            lighting={lighting}
            liveOverlay
            viewerCount={12480 + (hearts % 250)}
            onSelectColorway={onSelectColorway}
            onToggleExplode={() => setExploded((v) => !v)}
            onChangeLighting={setLighting}
          />
          <div className="nm-live-pinned-bar">
            <div className="nm-live-pinned-info">
              <span className="nm-flash-tag">
                {lang === 'vi' ? 'ĐANG GHIM GIỎ VÀNG' : 'PINNED LIVE DEAL'}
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

      {/* Middle: Interactive Live Viewer Chat + Live Voucher Drop */}
      <div className="nm-live-chat-col">
        <div className="nm-live-voucher-banner">
          <div>
            <div className="nm-tag-live">TIKTOK LIVE EXCLUSIVE</div>
            <h4>{lang === 'vi' ? 'Mã Độc Quyền Phiên Live Giảm 250K' : 'Live Exclusive 250K Voucher'}</h4>
            <p className="nm-muted-xs">
              {lang === 'vi'
                ? 'Tự động xếp tầng cùng Voucher Shop + Freeship 50K khi chốt đơn trên Live'
                : 'Auto-stacks with Shop Voucher + 50K Freeship during this Live session'}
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

        <div className="nm-chat-box">
          <div className="nm-chat-head">
            <strong>{lang === 'vi' ? 'Bình Luận Trực Tiếp' : 'Live Stream Chat'}</strong>
            <span className="nm-tag-emerald">0ms Auto-Reply Host</span>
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
                  ? 'Hỏi shop về màu sắc, tồn kho, mã giảm giá...'
                  : 'Ask host about colors, stock, or live deals...'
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
          <span className="nm-muted-xs">{lang === 'vi' ? 'Bấm để đổi sản phẩm xoay 3D trên Live' : 'Click to spotlight in 3D Live'}</span>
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
   2. SELLER CENTER (KÊNH NGƯỜI BÁN ĐA GIAN HÀNG)
   ========================================================================= */
export function SellerCenterView({
  lang,
  currency,
  products,
  orders,
  onRestockSku,
}: {
  readonly lang: Lang;
  readonly currency: Currency;
  readonly products: readonly MarketplaceProduct[];
  readonly orders: readonly OrderGroup[];
  readonly onRestockSku: (productId: string, addStock: number, addQuota: number) => void;
}) {
  const [selectedShopId, setSelectedShopId] = useState(SHOPS[0].id);
  const shop = SHOPS.find((s) => s.id === selectedShopId) ?? SHOPS[0];
  const shopProducts = useMemo(() => products.filter((p) => p.shopId === shop.id), [products, shop.id]);

  const gmvVnd = useMemo(
    () => shopProducts.reduce((sum, p) => sum + p.priceVnd * Math.min(240, Math.round(p.soldCount * 0.08)), 0),
    [shopProducts],
  );
  const liveOrderRevenue = useMemo(
    () =>
      orders.reduce(
        (sum, ord) =>
          sum + ord.subOrders.filter((s) => s.shopId === shop.id).reduce((acc, s) => acc + s.payableVnd, 0),
        0,
      ),
    [orders, shop.id],
  );

  return (
    <section className="nm-panel-stack">
      <div className="nm-seller-header">
        <div>
          <span className="nm-mall-tag">{lang === 'vi' ? 'KÊNH NGƯỜI BÁN ĐA GIAN HÀNG' : 'MULTI-VENDOR SELLER CENTER'}</span>
          <h2>{shop.name}</h2>
          <p className="nm-muted-xs">
            {shop.city} · ★ {shop.rating} · {lang === 'vi' ? 'Phản hồi chat' : 'Response'} {shop.responseRate}%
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

      <div className="nm-kpi-row">
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Doanh Thu 30 Ngày (GMV)' : '30D Shop GMV'}</span>
          <strong>{formatMoney(gmvVnd + liveOrderRevenue, currency)}</strong>
          <small className="nm-save-xs">+24.8% vs tháng trước</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Tỷ Lệ Chuyển Đổi Live' : 'Live Conversion'}</span>
          <strong>8.42%</strong>
          <small className="nm-muted-xs">3D Studio + Giỏ Vàng</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Đơn Tách Về Shop (Phiên Này)' : 'Session Sub-Orders'}</span>
          <strong>{orders.reduce((n, o) => n + o.subOrders.filter((s) => s.shopId === shop.id).length, 0)}</strong>
          <small className="nm-muted-xs">SLA Đóng Gói &lt; 2H</small>
        </div>
        <div className="nm-kpi-card">
          <span>{lang === 'vi' ? 'Tồn Kho Khả Dụng' : 'Available Inventory'}</span>
          <strong>{shopProducts.reduce((s, p) => s + p.stock, 0)} SKU</strong>
          <small className="nm-muted-xs">Optimistic Lock RowVersion</small>
        </div>
      </div>

      <div className="nm-table-card">
        <h4>{lang === 'vi' ? 'Quản Lý Tồn Kho & Chiến Dịch Flash Sale (Trực Tiếp Cập Nhật Lên Sàn)' : 'Live SKU Inventory & Flash Sale Campaign Control'}</h4>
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
