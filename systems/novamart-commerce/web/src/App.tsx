import { useEffect, useMemo, useState } from 'react';
import { CartCheckoutModal, OrdersModal } from './components/CartCheckoutModal';
import { ConcurrencyLabView, SellerCenterView, TikTokLiveStudio } from './components/LiveAndSellerViews';
import { ProductArtwork } from './components/ProductArtwork';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ProductStage3D, type LightingPreset } from './components/ProductStage3D';
import {
  INITIAL_LIVE_MESSAGES,
  INITIAL_PRODUCTS,
  INITIAL_REVIEWS,
  SHOPS,
  VOUCHERS,
} from './engine/catalogData';
import {
  filterAndSortProducts,
  formatMoney,
  getDiscountPercent,
  type SortMode,
} from './engine/marketplaceEngine';
import type {
  CartItem,
  Currency,
  Lang,
  LiveChatMessage,
  MainTab,
  MarketplaceProduct,
  OrderGroup,
  OrderStage,
  ProductCategory,
  ProductColorway,
  ProductReview,
  ShopProfile,
} from './engine/types';

const SHOP_MAP = new Map<string, ShopProfile>(SHOPS.map((s) => [s.id, s]));
const MALL_SHOP_IDS = new Set<string>(SHOPS.filter((s) => s.isMall).map((s) => s.id));

const CATEGORIES: readonly { id: ProductCategory; vi: string; en: string }[] = [
  { id: 'all', vi: 'Tất Cả', en: 'All' },
  { id: 'electronics', vi: 'Điện Tử', en: 'Electronics' },
  { id: 'sports', vi: 'Thể Thao', en: 'Sports' },
  { id: 'home', vi: 'Gia Dụng', en: 'Home & Coffee' },
  { id: 'beauty', vi: 'Làm Đẹp', en: 'Beauty' },
  { id: 'fashion', vi: 'Thời Trang', en: 'Fashion' },
  { id: 'accessories', vi: 'Phụ Kiện', en: 'Accessories' },
];

const TRENDING_TAGS = ['Tai nghe ANC', 'Giày Carbon', 'Đồng hồ Titan', 'Máy pha Espresso', 'Serum Vit C', 'Sạc GaN'];

function makeInitialCart(): CartItem[] {
  const p1 = INITIAL_PRODUCTS[0];
  const p2 = INITIAL_PRODUCTS[1];
  return [
    {
      key: `${p1.id}::${p1.colorways[0].id}`,
      productId: p1.id,
      shopId: p1.shopId,
      variantLabel: `${p1.shortName.vi} · ${p1.colorways[0].name.vi}`,
      colorHex: p1.colorways[0].primaryHex,
      unitPriceVnd: p1.priceVnd,
      originalPriceVnd: p1.originalPriceVnd,
      shippingFeeVnd: p1.shippingFeeVnd,
      quantity: 1,
      selected: true,
    },
    {
      key: `${p2.id}::${p2.colorways[0].id}::42`,
      productId: p2.id,
      shopId: p2.shopId,
      variantLabel: `${p2.shortName.vi} · ${p2.colorways[0].name.vi} · Size 42`,
      colorHex: p2.colorways[0].primaryHex,
      unitPriceVnd: p2.priceVnd,
      originalPriceVnd: p2.originalPriceVnd,
      shippingFeeVnd: p2.shippingFeeVnd,
      quantity: 1,
      selected: true,
    },
  ];
}

export default function App() {
  const [lang, setLang] = useState<Lang>('vi');
  const [currency, setCurrency] = useState<Currency>('VND');
  const [activeTab, setActiveTab] = useState<MainTab>('mall');

  const [products, setProducts] = useState<MarketplaceProduct[]>(() => [...INITIAL_PRODUCTS]);
  const [reviewsMap, setReviewsMap] = useState<Record<string, readonly ProductReview[]>>(INITIAL_REVIEWS);
  const [followedShops, setFollowedShops] = useState<Set<string>>(() => new Set(['shop-audio']));

  // 3D Stage Showcase state
  const [heroProductId, setHeroProductId] = useState<string>(INITIAL_PRODUCTS[0].id);
  const [heroColorway, setHeroColorway] = useState<ProductColorway>(INITIAL_PRODUCTS[0].colorways[0]);
  const [heroExploded, setHeroExploded] = useState(false);
  const [heroLighting, setHeroLighting] = useState<LightingPreset>('daylight');

  // Mall Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<ProductCategory>('all');
  const [mallOnly, setMallOnly] = useState(false);
  const [flashOnly, setFlashOnly] = useState(false);
  const [freeshipOnly, setFreeshipOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('popular');

  // Cart, Vouchers & Orders state
  const [cart, setCart] = useState<CartItem[]>(makeInitialCart);
  const [claimedVouchers, setClaimedVouchers] = useState<Set<string>>(
    () => new Set(['SHOP-AUDIO-120K', 'SHOP-SPORT-150K', 'NOVA-MEGA-10PCT', 'FREESHIP-MAX-50K']),
  );
  const [shopVouchers, setShopVouchers] = useState<Record<string, string>>({
    'shop-audio': 'SHOP-AUDIO-120K',
    'shop-sport': 'SHOP-SPORT-150K',
  });
  const [platformVoucher, setPlatformVoucher] = useState<string | null>('NOVA-MEGA-10PCT');
  const [freeshipVoucher, setFreeshipVoucher] = useState<string | null>('FREESHIP-MAX-50K');
  const [useNovaXu, setUseNovaXu] = useState(true);
  const [availableNovaXu, setAvailableNovaXu] = useState(65000);
  const [orders, setOrders] = useState<OrderGroup[]>([]);

  // Live chat & Flash Sale countdown
  const [liveMessages, setLiveMessages] = useState<LiveChatMessage[]>([...INITIAL_LIVE_MESSAGES]);
  const [countdownSec, setCountdownSec] = useState(6138);

  // Modals & Toast
  const [detailProductId, setDetailProductId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Real-time Flash Sale 1Hz countdown (pauses automatically when document hidden)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setCountdownSec((s) => (s > 1 ? s - 1 : 7200));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Pause background Three.js canvas cleanly whenever any modal/drawer is open (modalGL = 0)
  const anyModalOpen = cartOpen || ordersOpen || detailProductId !== null;
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: anyModalOpen } }));
  }, [anyModalOpen]);

  const heroProduct = useMemo(
    () => products.find((p) => p.id === heroProductId) ?? products[0],
    [products, heroProductId],
  );

  const heroProductsList = useMemo(() => products.slice(0, 6), [products]);
  const flashDeals = useMemo(() => products.filter((p) => p.isFlashSale).slice(0, 4), [products]);

  const filteredProducts = useMemo(
    () =>
      filterAndSortProducts(products, {
        category,
        query: searchQuery,
        mallOnly,
        flashOnly,
        freeshipOnly,
        sort: sortMode,
        mallShopIds: MALL_SHOP_IDS,
      }),
    [products, category, searchQuery, mallOnly, flashOnly, freeshipOnly, sortMode],
  );

  const detailProduct = useMemo(
    () => (detailProductId ? products.find((p) => p.id === detailProductId) ?? null : null),
    [detailProductId, products],
  );

  const cartTotalCount = useMemo(() => cart.reduce((s, i) => s + i.quantity, 0), [cart]);

  const selectHeroProduct = (p: MarketplaceProduct, cw?: ProductColorway) => {
    setHeroProductId(p.id);
    setHeroColorway(cw ?? p.colorways[0]);
  };

  const addToCart = (
    product: MarketplaceProduct,
    cw: ProductColorway = product.colorways[0],
    size?: string,
    qty = 1,
    openDrawer = false,
  ) => {
    const variantKey = `${product.id}::${cw.id}${size ? `::${size}` : ''}`;
    const variantLabel = `${product.shortName[lang]} · ${cw.name[lang]}${size ? ` · Size ${size}` : ''}`;

    // If Flash Sale, atomically decrement quota & bump RowVersion (Optimistic Lock)
    if (product.isFlashSale) {
      if (product.flashSaleSold >= product.flashSaleQuota) {
        showToast(lang === 'vi' ? '409 Conflict: Suất Flash Sale đã hết!' : '409 Conflict: Flash Sale quota exhausted!');
        return;
      }
      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id
            ? {
                ...item,
                flashSaleSold: Math.min(item.flashSaleQuota, item.flashSaleSold + qty),
                stock: Math.max(0, item.stock - qty),
                rowVersion: item.rowVersion + 1,
              }
            : item,
        ),
      );
    }

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === variantKey);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + qty, selected: true } : c));
      }
      return [
        ...prev,
        {
          key: variantKey,
          productId: product.id,
          shopId: product.shopId,
          variantLabel,
          colorHex: cw.primaryHex,
          unitPriceVnd: product.priceVnd,
          originalPriceVnd: product.originalPriceVnd,
          shippingFeeVnd: product.shippingFeeVnd,
          quantity: qty,
          selected: true,
        },
      ];
    });

    // Auto-select matching shop voucher if claimed
    const matchingShopVoucher = VOUCHERS.find((v) => v.layer === 'shop' && v.shopId === product.shopId);
    if (matchingShopVoucher && !shopVouchers[product.shopId]) {
      setShopVouchers((prev) => ({ ...prev, [product.shopId]: matchingShopVoucher.code }));
    }

    showToast(
      lang === 'vi'
        ? `Đã thêm "${product.shortName.vi}" vào giỏ hàng!`
        : `Added "${product.shortName.en}" to cart!`,
    );
    if (openDrawer) setCartOpen(true);
  };

  const handleConfirmOrder = (payload: {
    customerName: string;
    address: string;
    paymentMethod: 'VIETQR' | 'COD' | 'NOVAPAY';
    quoteGrandTotalVnd: number;
    quoteSavingsVnd: number;
    vietQrPayload: string;
  }) => {
    const selected = cart.filter((i) => i.selected);
    if (selected.length === 0) return;

    const byShop = new Map<string, CartItem[]>();
    for (const item of selected) {
      const arr = byShop.get(item.shopId);
      if (arr) arr.push(item);
      else byShop.set(item.shopId, [item]);
    }

    const seq = 1001 + orders.length;
    const orderGroupId = `NM261206${seq}`;
    const entries = Array.from(byShop.entries());
    const rawTotal = selected.reduce((s, i) => s + i.unitPriceVnd * i.quantity, 0);
    let allocated = 0;

    const subOrders = entries.map(([shopId, shopLines], idx) => {
      const shopRaw = shopLines.reduce((s, i) => s + i.unitPriceVnd * i.quantity, 0);
      const payable =
        idx === entries.length - 1
          ? Math.max(0, payload.quoteGrandTotalVnd - allocated)
          : rawTotal > 0
            ? Math.round((payload.quoteGrandTotalVnd * shopRaw) / rawTotal)
            : 0;
      allocated += payable;
      return {
        subOrderId: `${orderGroupId}-S${idx + 1}`,
        shopId,
        shopName: SHOP_MAP.get(shopId)?.name ?? shopId,
        payableVnd: payable,
        trackingCode: `NVXVN${seq}0${idx + 1}`,
        stage: 0 as OrderStage,
        items: shopLines.map((l) => {
          const prod = products.find((p) => p.id === l.productId);
          return {
            productId: l.productId,
            name: prod?.shortName ?? { vi: l.variantLabel, en: l.variantLabel },
            variantLabel: l.variantLabel,
            quantity: l.quantity,
            unitPriceVnd: l.unitPriceVnd,
          };
        }),
      };
    });

    const newOrder: OrderGroup = {
      orderGroupId,
      idempotencyKey: `idem-${orderGroupId}-${Date.now()}`,
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · 06/12/2026',
      customerName: payload.customerName,
      address: payload.address,
      paymentMethod: payload.paymentMethod,
      grandTotalVnd: payload.quoteGrandTotalVnd,
      totalSavingsVnd: payload.quoteSavingsVnd,
      vietQrPayload: payload.vietQrPayload,
      subOrders,
    };

    setOrders((prev) => [newOrder, ...prev]);
    setCart((prev) => prev.filter((i) => !i.selected));
    if (useNovaXu) setAvailableNovaXu((x) => Math.max(15000, x - 30000));
    setCartOpen(false);
    setOrdersOpen(true);
    showToast(
      lang === 'vi'
        ? `Đặt hàng thành công #${orderGroupId} — đã tách ${subOrders.length} vận đơn theo Shop!`
        : `Order #${orderGroupId} confirmed — split into ${subOrders.length} shop shipments!`,
    );
  };

  const handleSendLiveChat = (text: string) => {
    const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const buyerMsg: LiveChatMessage = {
      id: `lm-${Date.now()}`,
      user: 'Bạn (tinh.truong)',
      role: 'buyer',
      text,
      timestamp: nowStr,
    };
    const replyText =
      lang === 'vi'
        ? `Cảm ơn bạn đã hỏi về ${heroProduct.shortName.vi}! Hiện kho còn ${heroProduct.stock} chiếc, áp mã NOVA-LIVE-250K + Freeship 50K giao nhanh 2H nhé!`
        : `Thanks for asking about ${heroProduct.shortName.en}! We have ${heroProduct.stock} units left—claim NOVA-LIVE-250K + 50K Freeship now!`;
    const hostMsg: LiveChatMessage = {
      id: `lm-host-${Date.now() + 1}`,
      user: 'Host Bảo Trâm · NovaLive',
      role: 'host',
      text: replyText,
      timestamp: nowStr,
    };
    setLiveMessages((prev) => [...prev.slice(-18), buyerMsg, hostMsg]);
  };

  const handleRestockSku = (productId: string, addStock: number, addQuota: number) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              stock: p.stock + addStock,
              isFlashSale: addQuota > 0 ? true : p.isFlashSale,
              flashSaleQuota: addQuota > 0 ? p.flashSaleQuota + addQuota : p.flashSaleQuota,
              rowVersion: p.rowVersion + 1,
            }
          : p,
      ),
    );
    showToast(
      lang === 'vi'
        ? `Seller Center đã cập nhật tồn kho +${addStock}${addQuota ? ` & +${addQuota} suất Flash Sale` : ''} (RowVersion++)!`
        : `Seller Center restocked +${addStock}${addQuota ? ` & +${addQuota} Flash quota` : ''}!`,
    );
  };

  const hh = String(Math.floor(countdownSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((countdownSec % 3600) / 60)).padStart(2, '0');
  const ss = String(countdownSec % 60).padStart(2, '0');

  return (
    <div className="nm-app">
      {/* TOP SHOPEE × TIKTOK SUPER-APP HEADER */}
      <header className="nm-header">
        <div className="nm-container nm-header-top">
          <div className="nm-brand" onClick={() => setActiveTab('mall')}>
            <div className="nm-brand-mark">NM</div>
            <div>
              <div className="nm-brand-title">
                NovaMart <span>LIVE</span>
              </div>
              <div className="nm-brand-sub">
                {lang === 'vi' ? 'Sàn TMĐT Đa Gian Hàng · 5K RPS' : 'Multi-Vendor & Live-Commerce'}
              </div>
            </div>
          </div>

          <div className="nm-search-wrap">
            <div className="nm-search-bar">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'mall') setActiveTab('mall');
                }}
                placeholder={
                  lang === 'vi'
                    ? 'Tìm sản phẩm Mall, săn Flash Sale 12.12, Live Voucher -250K...'
                    : 'Search Official Mall, Flash Sale deals, Live Vouchers...'
                }
                aria-label="Search marketplace"
              />
              <button type="button" className="nm-search-btn" onClick={() => setActiveTab('mall')}>
                {lang === 'vi' ? 'Tìm' : 'Search'}
              </button>
            </div>
            <div className="nm-trending-row">
              {TRENDING_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="nm-trend-chip"
                  onClick={() => {
                    setSearchQuery(tag);
                    setActiveTab('mall');
                  }}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div className="nm-header-actions">
            <button
              type="button"
              className="nm-ghost-btn"
              onClick={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
            >
              {lang.toUpperCase()}
            </button>
            <button
              type="button"
              className="nm-ghost-btn"
              onClick={() => setCurrency((c) => (c === 'VND' ? 'USD' : 'VND'))}
            >
              {currency}
            </button>
            <button type="button" className="nm-ghost-btn" onClick={() => setOrdersOpen(true)}>
              {lang === 'vi' ? 'Đơn Hàng' : 'Orders'} ({orders.length})
            </button>
            <button
              type="button"
              className="nm-cart-btn"
              data-testid="open-cart-btn"
              onClick={() => setCartOpen(true)}
            >
              <span>{lang === 'vi' ? 'Giỏ Hàng' : 'Cart'}</span>
              <span className="nm-cart-badge">{cartTotalCount}</span>
            </button>
          </div>
        </div>

        {/* 5-Tab Super-App Navigation Bar */}
        <nav className="nm-nav-bar" aria-label="Primary marketplace views">
          <div className="nm-container nm-nav-inner">
            {(
              [
                { id: 'mall', vi: 'Sàn Mua Sắm Mall', en: 'Shopee Mall' },
                { id: 'live', vi: 'Live & Video (TikTok)', en: 'TikTok Live Shop' },
                { id: 'studio3d', vi: 'Phòng Xoay 3D 360°', en: '3D Product Studio' },
                { id: 'seller', vi: 'Kênh Người Bán (6 Shop)', en: 'Seller Center' },
                { id: 'concurrency', vi: 'Kiến Trúc 5,000 RPS', en: '5,000 RPS Lab' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`nm-nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.id === 'live' && <span className="nm-live-dot-sm" />}
                {tab[lang]}
              </button>
            ))}
          </div>
        </nav>
      </header>

      {/* MAIN CONTENT AREA */}
      <main className="nm-container nm-main">
        {activeTab === 'mall' && (
          <>
            {/* HERO BENTO: LEFT 3D SHOWCASE + RIGHT LIVE FLASH SALE & STACKED VOUCHERS */}
            <section className="nm-hero-grid">
              <div className="nm-hero-left">
                <ProductStage3D
                  product={heroProduct}
                  colorway={heroColorway}
                  lang={lang}
                  exploded={heroExploded}
                  lighting={heroLighting}
                  onSelectColorway={setHeroColorway}
                  onToggleExplode={() => setHeroExploded((v) => !v)}
                  onChangeLighting={setHeroLighting}
                />

                {/* Quick 6-Model 3D Switcher + Hero CTA */}
                <div className="nm-hero-strip">
                  <div className="nm-hero-thumbs">
                    {heroProductsList.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`nm-hero-thumb ${p.id === heroProduct.id ? 'active' : ''}`}
                        onClick={() => selectHeroProduct(p)}
                      >
                        <span className="nm-thumb-dot" style={{ background: p.colorways[0].primaryHex }} />
                        <span>{p.shortName[lang]}</span>
                      </button>
                    ))}
                  </div>
                  <div className="nm-hero-cta-row">
                    <div>
                      <div className="nm-hero-price-now">{formatMoney(heroProduct.priceVnd, currency)}</div>
                      <div className="nm-muted-xs">
                        {SHOP_MAP.get(heroProduct.shopId)?.name} · ★ {heroProduct.rating}
                      </div>
                    </div>
                    <div className="nm-hero-btn-group">
                      <button
                        type="button"
                        className="nm-btn-live-sm"
                        onClick={() => setActiveTab('live')}
                      >
                        {lang === 'vi' ? 'Vào Phiên Live' : 'Join Live'}
                      </button>
                      <button
                        type="button"
                        className="nm-btn-primary"
                        onClick={() => addToCart(heroProduct, heroColorway, heroProduct.sizes?.[2], 1, true)}
                      >
                        {lang === 'vi' ? 'Mua Ngay Flash Sale' : 'Buy Flash Deal'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: REAL-TIME FLASH SALE + STACKED VOUCHERS */}
              <div className="nm-hero-right">
                <div className="nm-flash-card">
                  <div className="nm-flash-head">
                    <div className="nm-flash-title">
                      <span className="nm-flash-bolt">⚡</span>
                      <strong>FLASH SALE</strong>
                      <div className="nm-timer" aria-label="Flash sale countdown">
                        <span>{hh}</span>:<span>{mm}</span>:<span>{ss}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="nm-link-btn"
                      onClick={() => setActiveTab('concurrency')}
                    >
                      {lang === 'vi' ? 'Kiểm chứng 409 Lock →' : '409 Lock Proof →'}
                    </button>
                  </div>

                  <div className="nm-flash-list">
                    {flashDeals.map((deal) => {
                      const pct = Math.min(100, Math.round((deal.flashSaleSold / Math.max(1, deal.flashSaleQuota)) * 100));
                      const disc = getDiscountPercent(deal.priceVnd, deal.originalPriceVnd);
                      const rem = Math.max(0, deal.flashSaleQuota - deal.flashSaleSold);
                      return (
                        <div key={deal.id} className="nm-flash-row">
                          <div
                            className="nm-flash-mini-art"
                            onClick={() => selectHeroProduct(deal)}
                            title={lang === 'vi' ? 'Xem xoay 3D' : 'Preview 3D'}
                          >
                            <ProductArtwork product={deal} />
                          </div>
                          <div className="nm-flash-info">
                            <div className="nm-flash-name" onClick={() => setDetailProductId(deal.id)}>
                              {deal.shortName[lang]}
                            </div>
                            <div className="nm-flash-price-line">
                              <strong>{formatMoney(deal.priceVnd, currency)}</strong>
                              <span className="nm-flash-tag">-{disc}%</span>
                            </div>
                            <div className="nm-progress-bar">
                              <div className="nm-progress-fill" style={{ width: `${pct}%` }} />
                              <span>
                                {rem > 0
                                  ? lang === 'vi'
                                    ? `Đã bán ${deal.flashSaleSold}/${deal.flashSaleQuota} · Còn ${rem}`
                                    : `Sold ${deal.flashSaleSold}/${deal.flashSaleQuota}`
                                  : lang === 'vi'
                                    ? 'CHÁY HÀNG (409)'
                                    : 'SOLD OUT'}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="nm-btn-primary-sm"
                            disabled={rem === 0}
                            onClick={() => addToCart(deal, deal.colorways[0], deal.sizes?.[2], 1, false)}
                          >
                            {lang === 'vi' ? 'Săn Deal' : 'Grab'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* VOUCHER WALLET STRIP (3 LAYERS) */}
                <div className="nm-voucher-strip-card">
                  <div className="nm-voucher-strip-head">
                    <strong>{lang === 'vi' ? 'Kho Mã Giảm Giá Xếp Tầng 3 Lớp' : '3-Layer Stackable Voucher Strip'}</strong>
                    <span className="nm-tag-emerald">Shop + Sàn + Freeship</span>
                  </div>
                  <div className="nm-voucher-pills">
                    {VOUCHERS.filter((v) => v.layer !== 'shop' || v.code === 'SHOP-AUDIO-120K').slice(0, 4).map((v) => {
                      const claimed = claimedVouchers.has(v.code);
                      return (
                        <button
                          key={v.code}
                          type="button"
                          className={`nm-v-chip ${claimed ? 'claimed' : ''}`}
                          onClick={() => {
                            setClaimedVouchers((prev) => new Set(prev).add(v.code));
                            if (v.layer === 'platform') setPlatformVoucher(v.code);
                            if (v.layer === 'freeship') setFreeshipVoucher(v.code);
                            showToast(
                              lang === 'vi'
                                ? `Đã lưu & áp dụng mã ${v.code} vào giỏ hàng!`
                                : `Claimed & applied ${v.code} to cart!`,
                            );
                          }}
                        >
                          <div className="nm-v-title">{v.title[lang]}</div>
                          <div className="nm-v-sub">
                            {v.subtitle[lang]} · <strong>{claimed ? '✓ Đã lưu' : 'Lưu mã'}</strong>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* CATEGORY & FILTER BAR */}
            <section className="nm-filter-bar">
              <div className="nm-cat-pills">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`nm-cat-pill ${category === c.id ? 'active' : ''}`}
                    onClick={() => setCategory(c.id)}
                  >
                    {c[lang]}
                  </button>
                ))}
              </div>
              <div className="nm-filter-controls">
                <label className="nm-check-chip">
                  <input type="checkbox" checked={mallOnly} onChange={(e) => setMallOnly(e.target.checked)} />
                  <span>NovaMall</span>
                </label>
                <label className="nm-check-chip">
                  <input type="checkbox" checked={flashOnly} onChange={(e) => setFlashOnly(e.target.checked)} />
                  <span>Flash Sale</span>
                </label>
                <label className="nm-check-chip">
                  <input type="checkbox" checked={freeshipOnly} onChange={(e) => setFreeshipOnly(e.target.checked)} />
                  <span>Freeship Xtra</span>
                </label>
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="nm-select-sm"
                  aria-label="Sort products"
                >
                  <option value="popular">{lang === 'vi' ? 'Phổ biến nhất' : 'Popular'}</option>
                  <option value="bestselling">{lang === 'vi' ? 'Bán chạy nhất' : 'Best Selling'}</option>
                  <option value="price-asc">{lang === 'vi' ? 'Giá: Thấp → Cao' : 'Price: Low → High'}</option>
                  <option value="price-desc">{lang === 'vi' ? 'Giá: Cao → Thấp' : 'Price: High → Low'}</option>
                  <option value="rating">{lang === 'vi' ? 'Đánh giá cao' : 'Top Rated'}</option>
                </select>
              </div>
            </section>

            {/* 18-SKU SHOPEE MARKETPLACE PRODUCT GRID */}
            <section className="nm-product-grid" aria-label="Marketplace products">
              {filteredProducts.map((p) => {
                const shop = SHOP_MAP.get(p.shopId);
                const disc = getDiscountPercent(p.priceVnd, p.originalPriceVnd);
                return (
                  <article key={p.id} className="nm-prod-card">
                    <div className="nm-prod-media" onClick={() => setDetailProductId(p.id)}>
                      <ProductArtwork product={p} />
                      <div className="nm-prod-badges">
                        {shop?.isMall && <span className="nm-mall-tag">MALL</span>}
                        {p.livePinned && <span className="nm-tag-live">LIVE</span>}
                      </div>
                      {disc > 0 && <span className="nm-disc-ribbon">-{disc}%</span>}
                    </div>

                    <div className="nm-prod-body">
                      <h3 className="nm-prod-title" onClick={() => setDetailProductId(p.id)}>
                        {p.name[lang]}
                      </h3>

                      <div className="nm-prod-tags">
                        {p.freeshipXtra && <span className="nm-mini-emerald">Freeship Xtra</span>}
                        {p.isFlashSale && <span className="nm-mini-coral">Flash Sale</span>}
                      </div>

                      <div className="nm-prod-price-row">
                        <strong className="nm-price-now">{formatMoney(p.priceVnd, currency)}</strong>
                        <span className="nm-price-old">{formatMoney(p.originalPriceVnd, currency)}</span>
                      </div>

                      <div className="nm-prod-meta">
                        <span className="nm-stars">★ {p.rating.toFixed(1)}</span>
                        <span>
                          {lang === 'vi' ? 'Đã bán' : 'Sold'} {(p.soldCount / 1000).toFixed(1)}k
                        </span>
                        <span>{shop?.city}</span>
                      </div>

                      <div className="nm-prod-actions">
                        <button
                          type="button"
                          className="nm-btn-outline-sm"
                          onClick={() => {
                            selectHeroProduct(p);
                            setActiveTab('studio3d');
                          }}
                        >
                          {lang === 'vi' ? 'Xoay 3D' : '3D View'}
                        </button>
                        <button
                          type="button"
                          className="nm-btn-primary-sm nm-grow"
                          onClick={() => addToCart(p, p.colorways[0], p.sizes?.[2], 1, false)}
                        >
                          {lang === 'vi' ? '+ Giỏ Hàng' : '+ Cart'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          </>
        )}

        {activeTab === 'live' && (
          <TikTokLiveStudio
            lang={lang}
            currency={currency}
            products={products}
            activeProduct={heroProduct}
            activeColorway={heroColorway}
            chatMessages={liveMessages}
            claimedVouchers={claimedVouchers}
            onSelectProduct={(p) => selectHeroProduct(p)}
            onSelectColorway={setHeroColorway}
            onSendChat={handleSendLiveChat}
            onQuickBuy={(p) => addToCart(p, heroColorway, p.sizes?.[2], 1, true)}
            onClaimLiveVoucher={() => {
              setClaimedVouchers((prev) => new Set(prev).add('NOVA-LIVE-250K'));
              setPlatformVoucher('NOVA-LIVE-250K');
              showToast(
                lang === 'vi'
                  ? 'Đã lưu & áp mã LIVE độc quyền NOVA-LIVE-250K!'
                  : 'Claimed & applied Live exclusive NOVA-LIVE-250K!',
              );
            }}
          />
        )}

        {activeTab === 'studio3d' && (
          <section className="nm-studio3d-layout">
            <div className="nm-studio3d-stage-col">
              <ProductStage3D
                product={heroProduct}
                colorway={heroColorway}
                lang={lang}
                exploded={heroExploded}
                lighting={heroLighting}
                onSelectColorway={setHeroColorway}
                onToggleExplode={() => setHeroExploded((v) => !v)}
                onChangeLighting={setHeroLighting}
              />
            </div>
            <div className="nm-studio3d-side">
              <span className="nm-mall-tag">3D PRODUCT SHOWROOM · PBR</span>
              <h2>{heroProduct.name[lang]}</h2>
              <p className="nm-detail-desc">{heroProduct.description[lang]}</p>
              <div className="nm-detail-price-box">
                <span className="nm-detail-price">{formatMoney(heroProduct.priceVnd, currency)}</span>
                <span className="nm-price-old">{formatMoney(heroProduct.originalPriceVnd, currency)}</span>
              </div>

              <div className="nm-variant-block">
                <label>{lang === 'vi' ? 'Chọn sản phẩm trưng bày 3D:' : 'Switch 3D Showcase Product:'}</label>
                <div className="nm-variant-pills">
                  {heroProductsList.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`nm-var-pill ${p.id === heroProduct.id ? 'active' : ''}`}
                      onClick={() => selectHeroProduct(p)}
                    >
                      {p.shortName[lang]}
                    </button>
                  ))}
                </div>
              </div>

              <ul className="nm-spec-list">
                {heroProduct.specs.map((s) => (
                  <li key={s.en}>✓ {s[lang]}</li>
                ))}
              </ul>

              <div className="nm-detail-actions">
                <button
                  type="button"
                  className="nm-btn-secondary"
                  onClick={() => setHeroExploded((v) => !v)}
                >
                  {lang === 'vi' ? (heroExploded ? 'Gom Khối 3D' : 'Tách Lớp Linh Kiện') : heroExploded ? 'Assemble' : 'Explode Cutaway'}
                </button>
                <button
                  type="button"
                  className="nm-btn-primary"
                  onClick={() => addToCart(heroProduct, heroColorway, heroProduct.sizes?.[2], 1, true)}
                >
                  {lang === 'vi' ? 'Chốt Đơn Ngay' : 'Add & Checkout'}
                </button>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'seller' && (
          <SellerCenterView
            lang={lang}
            currency={currency}
            products={products}
            orders={orders}
            onRestockSku={handleRestockSku}
          />
        )}

        {activeTab === 'concurrency' && <ConcurrencyLabView lang={lang} products={products} />}
      </main>

      {/* FOOTER */}
      <footer className="nm-footer">
        <div className="nm-container nm-footer-inner">
          <div>
            <strong>NovaMart Live v3.0</strong> — {lang === 'vi' ? 'Sàn TMĐT Đa Gian Hàng & Live-Commerce (.NET 10 + React 19 + Three.js 3D)' : 'Multi-Vendor Marketplace & Live-Commerce (.NET 10 + React 19 + Three.js)'}
          </div>
          <div className="nm-muted-xs">
            TVT Studio Flagship · Optimistic Concurrency 409 · 3-Layer Voucher Stacking · EMVCo VietQR
          </div>
        </div>
      </footer>

      {/* MODALS & DRAWERS */}
      <ProductDetailModal
        product={detailProduct}
        lang={lang}
        currency={currency}
        reviews={detailProduct ? reviewsMap[detailProduct.id] ?? INITIAL_REVIEWS['novapods-anc'] : []}
        followedShops={followedShops}
        onClose={() => setDetailProductId(null)}
        onToggleFollowShop={(shopId) => {
          setFollowedShops((prev) => {
            const next = new Set(prev);
            if (next.has(shopId)) next.delete(shopId);
            else next.add(shopId);
            return next;
          });
        }}
        onAddToCart={addToCart}
        onInspect3D={(p, cw) => {
          selectHeroProduct(p, cw);
          setActiveTab('studio3d');
        }}
        onSubmitReview={(productId, review) => {
          setReviewsMap((prev) => ({
            ...prev,
            [productId]: [review, ...(prev[productId] ?? [])],
          }));
          showToast(lang === 'vi' ? 'Đã đăng đánh giá xác thực!' : 'Verified review published!');
        }}
      />

      <CartCheckoutModal
        open={cartOpen}
        lang={lang}
        currency={currency}
        items={cart}
        claimedVouchers={claimedVouchers}
        shopVouchers={shopVouchers}
        platformVoucher={platformVoucher}
        freeshipVoucher={freeshipVoucher}
        useNovaXu={useNovaXu}
        availableNovaXu={availableNovaXu}
        onClose={() => setCartOpen(false)}
        onToggleItem={(key) => setCart((prev) => prev.map((c) => (c.key === key ? { ...c, selected: !c.selected } : c)))}
        onUpdateQty={(key, delta) =>
          setCart((prev) =>
            prev
              .map((c) => (c.key === key ? { ...c, quantity: Math.max(0, c.quantity + delta) } : c))
              .filter((c) => c.quantity > 0),
          )
        }
        onRemoveItem={(key) => setCart((prev) => prev.filter((c) => c.key !== key))}
        onSelectShopVoucher={(shopId, code) => setShopVouchers((prev) => ({ ...prev, [shopId]: code }))}
        onSelectPlatformVoucher={setPlatformVoucher}
        onSelectFreeshipVoucher={setFreeshipVoucher}
        onToggleNovaXu={() => setUseNovaXu((v) => !v)}
        onConfirmOrder={handleConfirmOrder}
      />

      <OrdersModal
        open={ordersOpen}
        lang={lang}
        currency={currency}
        orders={orders}
        onClose={() => setOrdersOpen(false)}
        onAdvanceSubOrder={(orderGroupId, subOrderId) => {
          setOrders((prev) =>
            prev.map((o) =>
              o.orderGroupId !== orderGroupId
                ? o
                : {
                    ...o,
                    subOrders: o.subOrders.map((s) =>
                      s.subOrderId === subOrderId ? { ...s, stage: Math.min(4, s.stage + 1) as OrderStage } : s,
                    ),
                  },
            ),
          );
        }}
      />

      {toast && (
        <div className="nm-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
