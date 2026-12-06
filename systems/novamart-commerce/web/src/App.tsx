import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CartCheckoutModal, OrdersModal } from './components/CartCheckoutModal';
import { DisputeCenterView } from './components/DisputeCenterView';
import { ConcurrencyLabView, SellerCenterView, TikTokLiveStudio } from './components/LiveAndSellerViews';
import { LiveHostStage3D } from './components/LiveHostStage3D';
import { ProductArtwork } from './components/ProductArtwork';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ProductStage3D, type LightingPreset } from './components/ProductStage3D';
import { IconBolt, IconCheck, IconStar } from './components/StudioIcons';
import {
  DEMO_ACCOUNTS,
  INITIAL_DISPUTES,
  INITIAL_ORDERS,
  arbitrateDisputeCase,
  buyerAcceptPartialOffer,
  openDisputeCase,
  sellerRespondToDispute,
} from './engine/accountAndDisputeEngine';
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
  AccountRole,
  CartItem,
  CheckoutPersonalForm,
  Currency,
  DisputeCase,
  DisputeReason,
  EscrowStatus,
  FlashHoldToken,
  Lang,
  LiveChatMessage,
  LiveTrafficEvent,
  MainTab,
  MarketplaceProduct,
  Model3DKind,
  OrderGroup,
  OrderStage,
  ProductCategory,
  ProductColorway,
  ProductReview,
  ShopProfile,
  UserAccount,
} from './engine/types';
import {
  createInitialDanmakuSeed,
  enqueueDanmaku,
  formatPurchaseToast,
  type DanmakuItem,
} from './engines/danmakuEngine';
import {
  AUTO_CYCLE_INTERVAL_SEC,
  createInitialDirectorState,
  getNextShowBeatId,
  selectShowBeat,
  toggleDirectorAutoCycle,
  triggerSkuPickupChoreography,
  type LiveShowBeatId,
} from './engines/liveShowDirector';
import { liveStudioAudio } from './engines/liveStudioAudio';
import {
  launchFlashSaleCampaign,
  tryConsumeIdempotencyToken,
  type FlashSaleCampaignDraft,
  type FlashSaleCampaignRecord,
} from './engines/v5CommerceEngine';

const SHOP_MAP = new Map<string, ShopProfile>(SHOPS.map((s) => [s.id, s]));
const MALL_SHOP_IDS = new Set<string>(SHOPS.filter((s) => s.isMall).map((s) => s.id));
const ProjectDocsDrawer = lazy(() => import('./components/ProjectDocsDrawer'));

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

const SIM_BUYER_HANDLES = ['minh.tuan***', 'ngoc.anh***', 'hoang.vu***', 'linh.chi***', 'bot.spam***', 'khanh.duy***'];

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

  // Account Auth & Role Mode State (Buyer Mode <-> Seller Mode <-> Arbiter Mode)
  const [accounts, setAccounts] = useState<UserAccount[]>(() => [...DEMO_ACCOUNTS]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      const saved = window.localStorage.getItem('novamart_v4_uid');
      return saved ?? DEMO_ACCOUNTS[0].id;
    } catch {
      return DEMO_ACCOUNTS[0].id;
    }
  });
  const [activeMode, setActiveMode] = useState<AccountRole>('buyer');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState<string | null>(null);

  const currentUser = useMemo(
    () => (currentUserId ? accounts.find((a) => a.id === currentUserId) ?? null : null),
    [accounts, currentUserId],
  );

  // Marketplace Catalog, Reviews, Orders, Disputes
  const [products, setProducts] = useState<MarketplaceProduct[]>(() => [...INITIAL_PRODUCTS]);
  const [reviewsMap, setReviewsMap] = useState<Record<string, readonly ProductReview[]>>(INITIAL_REVIEWS);
  const [followedShops, setFollowedShops] = useState<Set<string>>(() => new Set(['shop-audio']));
  const [orders, setOrders] = useState<OrderGroup[]>(() => [...INITIAL_ORDERS]);
  const [disputes, setDisputes] = useState<DisputeCase[]>(() => [...INITIAL_DISPUTES]);
  const [prefillDisputeSubId, setPrefillDisputeSubId] = useState<string | null>(null);

  // Real-Time Flash Sale Engine State + v5.0 Seller Campaigns
  const [flashTrafficMode, setFlashTrafficMode] = useState<'off' | 'normal' | 'peak'>('normal');
  const [holdTokens, setHoldTokens] = useState<FlashHoldToken[]>([]);
  const [activeCampaigns, setActiveCampaigns] = useState<FlashSaleCampaignRecord[]>([]);
  const [liveTrafficEvents, setLiveTrafficEvents] = useState<LiveTrafficEvent[]>([
    {
      id: 'ev-seed-1',
      text: 'tuan.kiet*** vừa khóa suất NovaPods Studio ANC (-45% · 14ms · RowVersion v2)',
      status: 200,
      timestamp: '19:52',
    },
  ]);

  // 3D Stage Showcase & v5.0 MC Live Show Choreography Director State
  const [heroStageView, setHeroStageView] = useState<'live-mc' | 'product-3d'>('live-mc');
  const [heroProductId, setHeroProductId] = useState<string>(INITIAL_PRODUCTS[0].id);
  const [heroColorway, setHeroColorway] = useState<ProductColorway>(INITIAL_PRODUCTS[0].colorways[0]);
  const [heroExploded, setHeroExploded] = useState(false);
  const [heroLighting, setHeroLighting] = useState<LightingPreset>('daylight');

  const [directorState, setDirectorState] = useState(() => createInitialDirectorState(INITIAL_PRODUCTS[0].id));
  const [pickupTriggerSeq, setPickupTriggerSeq] = useState(0);

  // v5.0 Live Floating Viewer Danmaku & Purchase Ticker State
  const [danmakuEnabled, setDanmakuEnabled] = useState(true);
  const [danmakuItems, setDanmakuItems] = useState<DanmakuItem[]>(() => createInitialDanmakuSeed('vi'));

  // v5.0 Opt-In Procedural Web Audio State (muted by default!)
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Mall Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<ProductCategory>('all');
  const [mallOnly, setMallOnly] = useState(false);
  const [flashOnly, setFlashOnly] = useState(false);
  const [freeshipOnly, setFreeshipOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('popular');

  // Cart, Multi-Voucher Stacking (Shop -10% + Platform + FreeShip -35K + NovaXu) & Anti-Double-Spend Guard
  const [cart, setCart] = useState<CartItem[]>(makeInitialCart);
  const [claimedVouchers, setClaimedVouchers] = useState<Set<string>>(
    () =>
      new Set([
        'SHOP-VIP-10PCT',
        'SHOP-AUDIO-120K',
        'SHOP-SPORT-150K',
        'NOVA-MEGA-10PCT',
        'FREESHIP-PLATFORM-35K',
        'FREESHIP-MAX-50K',
      ]),
  );
  const [shopVouchers, setShopVouchers] = useState<Record<string, string>>({
    'shop-audio': 'SHOP-VIP-10PCT',
    'shop-sport': 'SHOP-VIP-10PCT',
  });
  const [platformVoucher, setPlatformVoucher] = useState<string | null>('NOVA-MEGA-10PCT');
  const [freeshipVoucher, setFreeshipVoucher] = useState<string | null>('FREESHIP-PLATFORM-35K');
  const [useNovaXu, setUseNovaXu] = useState(true);
  const [checkoutNonce, setCheckoutNonce] = useState(1);
  const [consumedIdemTokens, setConsumedIdemTokens] = useState<ReadonlySet<string>>(() => new Set());
  const [idemGuardNotice, setIdemGuardNotice] = useState<string | null>(null);

  // Live chat & Flash Sale countdown
  const [liveMessages, setLiveMessages] = useState<LiveChatMessage[]>([...INITIAL_LIVE_MESSAGES]);
  const [countdownSec, setCountdownSec] = useState(6138);

  // Modals & Toast
  const [detailProductId, setDetailProductId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => setToast(msg);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist user login session
  useEffect(() => {
    try {
      if (currentUserId) window.localStorage.setItem('novamart_v4_uid', currentUserId);
      else window.localStorage.removeItem('novamart_v4_uid');
    } catch {
      // ignore storage restrictions
    }
  }, [currentUserId]);

  // Sync Web Audio auto-mute when Docs modal opens or document visibility changes
  useEffect(() => {
    liveStudioAudio.setSuspendedByModal(docsOpen);
  }, [docsOpen]);

  useEffect(() => {
    const onVis = () => liveStudioAudio.syncVisibility();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const anyModalOpen = cartOpen || ordersOpen || detailProductId !== null || authModalOpen || docsOpen;
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: anyModalOpen } }));
  }, [anyModalOpen]);

  // 1Hz Flash Sale countdown + subtle opt-in studio countdown tick during Flash Drop 99s
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setCountdownSec((s) => (s > 1 ? s - 1 : 7200));
      if (directorState.activeBeat === 'flash-drop' && !docsOpen) {
        liveStudioAudio.playCue('countdown-tick');
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [directorState.activeBeat, docsOpen]);

  // v5.0 Live Show Activity Director Auto-Cycle Timer
  useEffect(() => {
    if (!directorState.autoCycle) return;
    const id = window.setInterval(() => {
      if (document.hidden || anyModalOpen) return;
      setDirectorState((prev) => {
        if (!prev.autoCycle) return prev;
        return selectShowBeat(prev, getNextShowBeatId(prev.activeBeat));
      });
    }, AUTO_CYCLE_INTERVAL_SEC * 1000);
    return () => window.clearInterval(id);
  }, [directorState.autoCycle, anyModalOpen]);

  // Real-Time Flash Sale Competitor Traffic Simulator + Danmaku Live Purchase Feed
  useEffect(() => {
    if (flashTrafficMode === 'off') return;
    const intervalMs = flashTrafficMode === 'peak' ? 2400 : 4800;
    let tickCount = 0;
    const id = window.setInterval(() => {
      if (document.hidden || anyModalOpen) return;
      tickCount += 1;
      const actor = SIM_BUYER_HANDLES[tickCount % SIM_BUYER_HANDLES.length];
      const isSpam = actor.startsWith('bot.');
      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      if (isSpam) {
        setLiveTrafficEvents((prev) => [
          {
            id: `ev-${Date.now()}`,
            text: `${actor} gửi trùng Idempotency-Key -> Bị chặn tức thì 409 DUPLICATE_KEY (6ms)`,
            status: 409,
            timestamp: nowStr,
          },
          ...prev.slice(0, 5),
        ]);
        return;
      }

      setProducts((prev) => {
        const activeFlash = prev.filter((p) => p.isFlashSale && p.flashSaleSold < p.flashSaleQuota - 1);
        if (activeFlash.length === 0) return prev;
        const target = activeFlash[tickCount % activeFlash.length];
        const disc = getDiscountPercent(target.priceVnd, target.originalPriceVnd);
        setLiveTrafficEvents((evs) => [
          {
            id: `ev-${Date.now()}`,
            text: `${actor} vừa khóa suất ${target.shortName.vi} · RowVersion v${target.rowVersion + 1} (${11 + (tickCount % 9)}ms)`,
            status: 200,
            timestamp: nowStr,
          },
          ...evs.slice(0, 5),
        ]);
        setDanmakuItems((q) =>
          enqueueDanmaku(q, {
            id: `dmk-sim-${Date.now()}-${tickCount}`,
            kind: 'purchase',
            author: actor.replace('***', ''),
            text:
              lang === 'en'
                ? `just locked 1x ${target.shortName.en} -${disc}%`
                : `vừa chốt 1x ${target.shortName.vi} -${disc}%`,
            badge: `-${disc}%`,
            createdAtMs: Date.now(),
          }),
        );
        return prev.map((p) =>
          p.id === target.id
            ? { ...p, flashSaleSold: p.flashSaleSold + 1, rowVersion: p.rowVersion + 1 }
            : p,
        );
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [flashTrafficMode, anyModalOpen, lang]);

  const heroProduct = useMemo(
    () => products.find((p) => p.id === heroProductId) ?? products[0],
    [products, heroProductId],
  );
  const heroProductsList = useMemo(() => products.slice(0, 6), [products]);
  const flashDeals = useMemo(() => products.filter((p) => p.isFlashSale).slice(0, 4), [products]);
  const openDisputesCount = useMemo(
    () =>
      disputes.filter(
        (d) => d.status === 'DISPUTE_OPENED' || d.status === 'SELLER_RESPONDED' || d.status === 'ESCALATED_ARBITER',
      ).length,
    [disputes],
  );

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

  const handleToggleSound = () => {
    const next = liveStudioAudio.setEnabled(!soundEnabled);
    setSoundEnabled(next);
    if (next) {
      liveStudioAudio.playCue('beat-transition');
      showToast(lang === 'vi' ? 'Đã bật âm thanh hiệu ứng Live Studio!' : 'Live Studio Web Audio foley enabled!');
    } else {
      showToast(lang === 'vi' ? 'Đã tắt âm thanh Live Studio.' : 'Live Studio audio muted.');
    }
  };

  const handleSelectLiveBeat = (beatId: LiveShowBeatId) => {
    setDirectorState((prev) => selectShowBeat(prev, beatId));
    if (beatId === 'product-closeup' || beatId === 'flash-drop') {
      setPickupTriggerSeq((n) => n + 1);
    }
    liveStudioAudio.playCue('beat-transition');
  };

  const handleToggleAutoCycle = () => {
    setDirectorState((prev) => toggleDirectorAutoCycle(prev));
  };

  const switchRoleMode = (nextMode: AccountRole, keepCurrentTab = false) => {
    if (!currentUser) {
      setAuthPromptReason('Đăng nhập tài khoản để chuyển đổi giữa Chế độ Người Mua, Người Bán & Trọng Tài.');
      setAuthModalOpen(true);
      return;
    }
    setActiveMode(nextMode);
    if (keepCurrentTab) {
      showToast(
        nextMode === 'seller'
          ? 'Đã chuyển góc nhìn Chủ Shop (Seller Mode) ngay tại Tranh Chấp!'
          : nextMode === 'arbiter'
            ? 'Đã chuyển góc nhìn Trọng Tài Sàn (Escrow Arbitration)!'
            : 'Đã chuyển góc nhìn Người Mua (Buyer Mode)!',
      );
      return;
    }
    if (nextMode === 'seller') {
      setActiveTab('seller');
      showToast(lang === 'vi' ? 'Đã chuyển sang Chế Độ Người Bán (Seller Center)!' : 'Switched to Seller Mode!');
    } else if (nextMode === 'arbiter') {
      setActiveTab('disputes');
      showToast(lang === 'vi' ? 'Đã chuyển sang Chế Độ Trọng Tài Sàn (Escrow Arbitration)!' : 'Switched to Arbiter Mode!');
    } else {
      if (activeTab === 'seller') setActiveTab('mall');
      showToast(lang === 'vi' ? 'Đã chuyển sang Chế Độ Người Mua (Buyer Mode)!' : 'Switched to Buyer Mode!');
    }
  };

  const selectHeroProduct = (p: MarketplaceProduct, cw?: ProductColorway) => {
    setHeroProductId(p.id);
    setHeroColorway(cw ?? p.colorways[0]);
    setDirectorState((prev) => triggerSkuPickupChoreography(prev, p.id));
    setPickupTriggerSeq((n) => n + 1);
    liveStudioAudio.playCue('beat-transition');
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

    if (product.isFlashSale) {
      if (product.flashSaleSold >= product.flashSaleQuota) {
        showToast(lang === 'vi' ? '409 Conflict: Suất Flash Sale đã cháy hàng!' : '409 Conflict: Flash Sale quota exhausted!');
        return;
      }
      const nextVer = product.rowVersion + 1;
      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id
            ? {
                ...item,
                flashSaleSold: Math.min(item.flashSaleQuota, item.flashSaleSold + qty),
                stock: Math.max(0, item.stock - qty),
                rowVersion: nextVer,
              }
            : item,
        ),
      );
      setHoldTokens((prev) => [
        {
          productId: product.id,
          tokenCode: `HOLD-${product.id.slice(0, 4).toUpperCase()}-V${nextVer}`,
          rowVersion: nextVer,
          expiresAtMs: Date.now() + 5 * 60 * 1000,
        },
        ...prev.filter((t) => t.productId !== product.id),
      ]);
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

    if (!shopVouchers[product.shopId]) {
      setShopVouchers((prev) => ({ ...prev, [product.shopId]: 'SHOP-VIP-10PCT' }));
    }

    setIdemGuardNotice(null);
    liveStudioAudio.playCue('add-to-cart');

    showToast(
      lang === 'vi'
        ? `Đã khóa suất & thêm "${product.shortName.vi}" vào giỏ hàng!`
        : `Reserved & added "${product.shortName.en}" to cart!`,
    );
    if (openDrawer) setCartOpen(true);
  };

  const handleConfirmOrder = (payload: {
    form: CheckoutPersonalForm;
    quoteGrandTotalVnd: number;
    quoteSavingsVnd: number;
    vietQrPayload: string;
    idempotencyToken: string;
  }) => {
    if (!currentUser) return;
    const selected = cart.filter((i) => i.selected);
    if (selected.length === 0) return;

    // Anti-double-spend Idempotency Token enforcement (HTTP 409 on replay)
    const idemCheck = tryConsumeIdempotencyToken(consumedIdemTokens, payload.idempotencyToken);
    if (!idemCheck.accepted) {
      setIdemGuardNotice(`409 DUPLICATE_IDEMPOTENCY_KEY: Token ${idemCheck.token} đã được sử dụng!`);
      showToast(`409 Conflict: Chặn trùng đơn với khóa ${idemCheck.token}!`);
      return;
    }
    setConsumedIdemTokens(idemCheck.nextConsumed);
    setIdemGuardNotice(null);
    setCheckoutNonce((n) => n + 1);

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
        escrowStatus: 'HELD_IN_ESCROW' as EscrowStatus,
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

    const fullAddr = `${payload.form.streetAddress}, ${payload.form.district}, ${payload.form.province}`;
    const newOrder: OrderGroup = {
      orderGroupId,
      idempotencyKey: idemCheck.token,
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · 06/12/2026',
      buyerEmail: currentUser.email,
      customerName: payload.form.fullName,
      phoneVn: payload.form.phoneVn,
      address: fullAddr,
      vatInfo: payload.form.requireVatInvoice
        ? `${payload.form.companyName} · MST ${payload.form.taxCode}`
        : undefined,
      paymentMethod: payload.form.paymentMethod,
      grandTotalVnd: payload.quoteGrandTotalVnd,
      totalSavingsVnd: payload.quoteSavingsVnd,
      vietQrPayload: payload.vietQrPayload,
      subOrders,
    };

    // Deduct NovaPay wallet & NovaXu if used
    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id !== currentUser.id) return acc;
        return {
          ...acc,
          novaPayBalanceVnd:
            payload.form.paymentMethod === 'NOVAPAY'
              ? Math.max(0, acc.novaPayBalanceVnd - payload.quoteGrandTotalVnd)
              : acc.novaPayBalanceVnd,
          novaXu: useNovaXu ? Math.max(10_000, acc.novaXu - 25_000) : acc.novaXu + 5_000,
        };
      }),
    );

    // Instant Live Danmaku Purchase Toast & MC Deal Sealed choreography!
    const primaryLine = selected[0];
    const primaryProd = products.find((p) => p.id === primaryLine.productId);
    const primaryDisc = getDiscountPercent(primaryLine.unitPriceVnd, primaryLine.originalPriceVnd);
    const toastCopy = formatPurchaseToast({
      buyerName: payload.form.fullName || currentUser.fullName,
      quantity: primaryLine.quantity,
      productShortName: primaryProd?.shortName[lang] ?? primaryLine.variantLabel,
      discountPercent: primaryDisc,
      lang,
    });
    setDanmakuItems((q) =>
      enqueueDanmaku(q, {
        id: `dmk-order-${Date.now()}`,
        kind: 'purchase',
        author: '',
        text: toastCopy,
        badge: 'CHỐT ĐƠN',
        createdAtMs: Date.now(),
      }),
    );
    setDirectorState((prev) => selectShowBeat(prev, 'deal-sealed'));
    liveStudioAudio.playCue('order-confirmed');

    setOrders((prev) => [newOrder, ...prev]);
    setCart((prev) => prev.filter((i) => !i.selected));
    setHoldTokens([]);
    setCartOpen(false);
    setOrdersOpen(true);
    showToast(
      lang === 'vi'
        ? `Đặt hàng #${orderGroupId} thành công (${idemCheck.token}) — Đã tách ${subOrders.length} đơn con & khóa Ký Quỹ Escrow!`
        : `Order #${orderGroupId} placed (${idemCheck.token}) — split into ${subOrders.length} Escrow shipments!`,
    );
  };

  const syncSubOrderEscrow = (subOrderId: string, nextStatus: EscrowStatus, refundBuyerVnd = 0) => {
    setOrders((prev) =>
      prev.map((o) => ({
        ...o,
        subOrders: o.subOrders.map((s) => (s.subOrderId === subOrderId ? { ...s, escrowStatus: nextStatus } : s)),
      })),
    );
    if (refundBuyerVnd > 0 && currentUser) {
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.role === 'buyer' ? { ...acc, novaPayBalanceVnd: acc.novaPayBalanceVnd + refundBuyerVnd } : acc,
        ),
      );
    }
  };

  const handleOpenDispute = (payload: {
    orderGroupId: string;
    subOrderId: string;
    reason: DisputeReason;
    claimText: string;
    hasUnboxVideo: boolean;
    hasCarrierWeightMismatch: boolean;
    evidenceCode: string;
    requestedRefundVnd: number;
  }) => {
    const order = orders.find((o) => o.orderGroupId === payload.orderGroupId);
    const sub = order?.subOrders.find((s) => s.subOrderId === payload.subOrderId);
    if (!order || !sub) return;

    const newCase = openDisputeCase({
      seq: 102 + disputes.length,
      orderGroupId: order.orderGroupId,
      subOrderId: sub.subOrderId,
      shopId: sub.shopId,
      shopName: sub.shopName,
      buyerName: currentUser?.fullName ?? order.customerName,
      buyerEmail: currentUser?.email ?? order.buyerEmail,
      productSummary: sub.items.map((x) => `${x.name.vi} ×${x.quantity}`).join(', '),
      escrowAmountVnd: sub.payableVnd,
      reason: payload.reason,
      buyerClaimText: payload.claimText,
      hasUnboxVideo: payload.hasUnboxVideo,
      hasCarrierWeightMismatch: payload.hasCarrierWeightMismatch,
      evidenceCode: payload.evidenceCode,
      requestedRefundVnd: payload.requestedRefundVnd,
    });

    setDisputes((prev) => [newCase, ...prev]);
    syncSubOrderEscrow(sub.subOrderId, 'DISPUTE_OPENED');
    showToast(`Đã mở hồ sơ ${newCase.disputeId} & đóng băng ${formatMoney(sub.payableVnd, currency)} tại Ký Quỹ Sàn!`);
  };

  const handleSellerDisputeAction = (
    disputeId: string,
    action: {
      decision: 'ACCEPT_FULL_REFUND' | 'OFFER_PARTIAL' | 'ESCALATE_ARBITER';
      proposedPartialRefundVnd?: number;
      providedPackingCctv: boolean;
      note: string;
    },
  ) => {
    setDisputes((prev) =>
      prev.map((d) => {
        if (d.disputeId !== disputeId) return d;
        const next = sellerRespondToDispute(d, action);
        syncSubOrderEscrow(next.subOrderId, next.status, next.finalBuyerRefundVnd);
        return next;
      }),
    );
    if (action.decision === 'ACCEPT_FULL_REFUND') {
      liveStudioAudio.playCue('dispute-resolved');
    }
    showToast(
      action.decision === 'ACCEPT_FULL_REFUND'
        ? 'Shop đã chấp nhận hoàn 100% — Tiền Escrow đã hoàn về Ví NovaPay Người Mua!'
        : action.decision === 'OFFER_PARTIAL'
          ? 'Shop đã gửi đề xuất hòa giải hoàn một phần tới Người Mua!'
          : 'Shop đã nộp bằng chứng CCTV & đẩy hồ sơ lên Trọng Tài Sàn!',
    );
  };

  const handleBuyerAcceptPartial = (disputeId: string) => {
    setDisputes((prev) =>
      prev.map((d) => {
        if (d.disputeId !== disputeId) return d;
        const next = buyerAcceptPartialOffer(d);
        syncSubOrderEscrow(next.subOrderId, next.status, next.finalBuyerRefundVnd);
        return next;
      }),
    );
    liveStudioAudio.playCue('dispute-resolved');
    showToast('Hòa giải thành công — Đã hoàn tiền một phần vào Ví NovaPay & tất toán cho Shop!');
  };

  const handleBuyerEscalate = (disputeId: string) => {
    setDisputes((prev) =>
      prev.map((d) => {
        if (d.disputeId !== disputeId) return d;
        const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · 06/12';
        const next: DisputeCase = {
          ...d,
          status: 'ESCALATED_ARBITER',
          auditTrail: [
            ...d.auditTrail,
            {
              timestamp: nowStr,
              actorRole: 'BUYER',
              action: 'BUYER_REJECT_AND_ESCALATE',
              note: 'Người mua từ chối hoàn một phần — yêu cầu Trọng Tài Sàn phán quyết bằng chứng.',
            },
          ],
        };
        syncSubOrderEscrow(next.subOrderId, 'ESCALATED_ARBITER');
        return next;
      }),
    );
    showToast('Đã đẩy hồ sơ lên Trọng Tài Sàn — hãy chuyển sang "Góc Trọng Tài Sàn" để ban hành phán quyết!');
  };

  const handleArbiterVerdict = (disputeId: string) => {
    setDisputes((prev) =>
      prev.map((d) => {
        if (d.disputeId !== disputeId) return d;
        const resolved = arbitrateDisputeCase(d);
        syncSubOrderEscrow(resolved.subOrderId, resolved.status, resolved.finalBuyerRefundVnd);
        showToast(`Trọng Tài đã phán quyết ${resolved.disputeId}: ${resolved.status}!`);
        return resolved;
      }),
    );
    liveStudioAudio.playCue('dispute-resolved');
  };

  const handlePublishNewProduct = (draft: {
    shopId: string;
    nameVi: string;
    category: Exclude<ProductCategory, 'all'>;
    priceVnd: number;
    originalPriceVnd: number;
    stock: number;
    model3d: Model3DKind;
  }) => {
    const newSku: MarketplaceProduct = {
      id: `sku-seller-${Date.now()}`,
      shopId: draft.shopId,
      name: { vi: draft.nameVi, en: draft.nameVi },
      shortName: { vi: draft.nameVi.slice(0, 26), en: draft.nameVi.slice(0, 26) },
      description: {
        vi: 'Sản phẩm chính hãng vừa đăng mới trực tiếp từ Kênh Người Bán NovaMart Seller Center, bảo hành 12 tháng & bảo vệ Ký Quỹ Escrow.',
        en: 'Newly published official product from NovaMart Seller Center with 12-month warranty & Escrow protection.',
      },
      category: draft.category,
      priceVnd: draft.priceVnd,
      originalPriceVnd: draft.originalPriceVnd,
      shippingFeeVnd: 25_000,
      rating: 5.0,
      reviewCount: 1,
      soldCount: 1,
      stock: draft.stock,
      isFlashSale: true,
      flashSaleQuota: Math.min(30, draft.stock),
      flashSaleSold: 1,
      freeshipXtra: true,
      livePinned: true,
      model3d: draft.model3d,
      artworkTone: '#FFF1EE',
      specs: [{ vi: 'Đăng bán trực tiếp từ Seller Mode · Hàng chính hãng Mall', en: 'Published live from Seller Center' }],
      colorways: [
        { id: 'seller-coral', name: { vi: 'Phiên Bản Chuẩn', en: 'Signature Edition' }, primaryHex: '#EE4D2D', accentHex: '#F59E0B', surfaceHex: '#1E293B' },
        { id: 'seller-obsidian', name: { vi: 'Đen Titan', en: 'Obsidian Titanium' }, primaryHex: '#1E293B', accentHex: '#38BDF8', surfaceHex: '#0F172A' },
      ],
      rowVersion: 1,
    };
    setProducts((prev) => [newSku, ...prev]);
    showToast(`Đã đăng bán "${draft.nameVi}" lên Sàn & Giỏ Vàng Live thành công!`);
  };

  // v5.0 Seller Flash-Sale Campaign Creator -> pushes LIVE into Buyer Broadcast Stream immediately!
  const handleLaunchFlashSaleCampaign = (draft: FlashSaleCampaignDraft) => {
    const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const res = launchFlashSaleCampaign(products, draft, activeCampaigns.length + 1, nowStr);
    if (!res.valid || !res.campaign || !res.updatedProducts) {
      showToast(res.error ?? 'Không thể khởi chạy chiến dịch Flash Sale.');
      return;
    }

    setProducts([...res.updatedProducts]);
    setActiveCampaigns((prev) => [res.campaign!, ...prev]);
    if (res.countdownSeconds) {
      setCountdownSec(res.countdownSeconds);
    }

    const launchedProd = res.updatedProducts[0];
    setHeroProductId(launchedProd.id);
    setHeroColorway(launchedProd.colorways[0]);
    setDirectorState((prev) => selectShowBeat(prev, 'flash-drop'));
    setPickupTriggerSeq((n) => n + 1);

    const announcement = res.liveBroadcastMessage?.[lang] ?? res.campaign.title;
    setLiveMessages((prev) => [
      ...prev.slice(-18),
      {
        id: `lm-camp-${Date.now()}`,
        user: 'MC Bảo Trâm · NovaLive',
        role: 'host',
        text: announcement,
        timestamp: nowStr,
      },
    ]);
    setDanmakuItems((q) =>
      enqueueDanmaku(q, {
        id: `dmk-camp-${Date.now()}`,
        kind: 'campaign',
        author: 'SELLER LIVE',
        text: `${res.campaign!.title} · ${formatMoney(res.campaign!.flashPriceVnd, currency)} (-${res.campaign!.discountPercent}%)`,
        badge: 'FLASH DROP',
        createdAtMs: Date.now(),
      }),
    );
    liveStudioAudio.playCue('beat-transition');

    showToast(
      lang === 'vi'
        ? `Đã phát sóng chiến dịch ${res.campaign.campaignId} (${res.campaign.title}) lên Live MC Bảo Trâm!`
        : `Launched ${res.campaign.campaignId} LIVE into Buyer Broadcast stream!`,
    );
  };

  const handleSendLiveChat = (text: string) => {
    const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const sender = currentUser ? `${currentUser.fullName} (${activeMode.toUpperCase()})` : 'Khách xem Live';
    const buyerMsg: LiveChatMessage = {
      id: `lm-${Date.now()}`,
      user: sender,
      role: 'buyer',
      text,
      timestamp: nowStr,
    };
    const replyText =
      lang === 'vi'
        ? `Chào ${currentUser?.fullName ?? 'bạn'}! Mẫu ${heroProduct.shortName.vi} trên tay MC còn đúng ${Math.max(
            0,
            heroProduct.flashSaleQuota - heroProduct.flashSaleSold,
          )} suất giảm giá, áp xếp tầng Shop -10% + FreeShip -35K + NOVA-LIVE-250K nhé!`
        : `Hi ${currentUser?.fullName ?? 'friend'}! ${heroProduct.shortName.en} is live in hand—stack Shop -10% + FreeShip -35K + NOVA-LIVE-250K with full Escrow!`;
    const hostMsg: LiveChatMessage = {
      id: `lm-host-${Date.now() + 1}`,
      user: 'MC Bảo Trâm · NovaLive',
      role: 'host',
      text: replyText,
      timestamp: nowStr,
    };
    setLiveMessages((prev) => [...prev.slice(-18), buyerMsg, hostMsg]);
    setDanmakuItems((q) =>
      enqueueDanmaku(q, {
        id: `dmk-chat-${Date.now()}`,
        kind: 'chat',
        author: currentUser?.fullName ?? 'Viewer',
        text,
        badge: 'LIVE CHAT',
        createdAtMs: Date.now(),
      }),
    );
  };

  const handleAdvanceSubOrder = (orderGroupId: string, subOrderId: string) => {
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
        ? `Seller Center đã cập nhật +${addStock} kho${addQuota ? ` & +${addQuota} suất Flash Sale` : ''} (RowVersion++)!`
        : `Seller Center restocked +${addStock}!`,
    );
  };

  const hh = String(Math.floor(countdownSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((countdownSec % 3600) / 60)).padStart(2, '0');
  const ss = String(countdownSec % 60).padStart(2, '0');

  return (
    <div className={`nm-app mode-${activeMode}`}>
      {/* TOP ACCOUNT & BUYER / SELLER / ARBITER MODE UTILITY BAR */}
      <div className="nm-utility-bar">
        <div className="nm-container nm-utility-inner">
          <div className="nm-mode-switcher" role="group" aria-label="Account Mode Switcher">
            <span className="nm-utility-label">{lang === 'vi' ? 'Chế độ tài khoản:' : 'Account Mode:'}</span>
            {(
              [
                { id: 'buyer', vi: 'Người Mua Hàng', en: 'Buyer Mode' },
                { id: 'seller', vi: 'Người Bán Hàng (Shop)', en: 'Seller Mode' },
                { id: 'arbiter', vi: 'Trọng Tài Tranh Chấp', en: 'Arbiter Mode' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                className={`nm-mode-btn ${activeMode === m.id ? 'active' : ''}`}
                onClick={() => switchRoleMode(m.id)}
              >
                {m[lang]}
              </button>
            ))}
          </div>

          <div className="nm-account-bar">
            <Suspense fallback={null}>
              <ProjectDocsDrawer lang={lang} onOpenChange={setDocsOpen} />
            </Suspense>
            {currentUser ? (
              <>
                <span className="nm-wallet-pill">
                  Ví NovaPay: <strong>{formatMoney(currentUser.novaPayBalanceVnd, currency)}</strong> ·{' '}
                  {currentUser.novaXu.toLocaleString('vi-VN')} Xu
                </span>
                <button
                  type="button"
                  className="nm-user-chip"
                  onClick={() => {
                    setAuthPromptReason(null);
                    setAuthModalOpen(true);
                  }}
                >
                  <strong>{currentUser.fullName}</strong> ({currentUser.tierLabel[lang]})
                </button>
                <button
                  type="button"
                  className="nm-logout-btn"
                  onClick={() => {
                    setCurrentUserId(null);
                    setActiveMode('buyer');
                    showToast('Đã đăng xuất — Bạn đang ở chế độ Khách.');
                  }}
                >
                  {lang === 'vi' ? 'Đăng xuất' : 'Logout'}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="nm-login-cta"
                data-testid="open-auth-btn"
                onClick={() => {
                  setAuthPromptReason(null);
                  setAuthModalOpen(true);
                }}
              >
                {lang === 'vi' ? 'Đăng Nhập / Đăng Ký Tài Khoản' : 'Sign In / Register'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MAIN HEADER */}
      <header className="nm-header">
        <div className="nm-container nm-header-top">
          <div className="nm-brand" onClick={() => setActiveTab('mall')}>
            <div className="nm-brand-mark">NM</div>
            <div>
              <div className="nm-brand-title">
                NovaMart <span>LIVE v5.0</span>
              </div>
              <div className="nm-brand-sub">
                {activeMode === 'seller'
                  ? 'Kênh Người Bán · Chiến Dịch Flash Sale & Ký Quỹ'
                  : activeMode === 'arbiter'
                    ? 'Trung Tâm Trọng Tài Tranh Chấp Escrow'
                    : 'Sàn TMĐT Đa Gian Hàng · MC 3D Live Studio & Danmaku'}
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
                    ? 'Tìm sản phẩm Mall, săn Flash Sale Real-Time, Live MC Bảo Trâm...'
                    : 'Search Official Mall, Real-Time Flash Sale, Live Studio...'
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
            <button type="button" className="nm-ghost-btn" onClick={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}>
              {lang.toUpperCase()}
            </button>
            <button type="button" className="nm-ghost-btn" onClick={() => setCurrency((c) => (c === 'VND' ? 'USD' : 'VND'))}>
              {currency}
            </button>
            <button type="button" className="nm-ghost-btn" onClick={() => setOrdersOpen(true)}>
              {lang === 'vi' ? 'Đơn Hàng' : 'Orders'} ({orders.length})
            </button>
            <button type="button" className="nm-cart-btn" data-testid="open-cart-btn" onClick={() => setCartOpen(true)}>
              <span>{lang === 'vi' ? 'Giỏ Hàng' : 'Cart'}</span>
              <span className="nm-cart-badge">{cartTotalCount}</span>
            </button>
          </div>
        </div>

        {/* 6-Tab Super-App Navigation Bar */}
        <nav className="nm-nav-bar" aria-label="Primary marketplace views">
          <div className="nm-container nm-nav-inner">
            {(
              [
                { id: 'mall', vi: 'Sàn Mua Sắm Mall', en: 'Shopee Mall' },
                { id: 'live', vi: 'Live & Video (MC 3D)', en: 'TikTok Live MC' },
                { id: 'studio3d', vi: 'Phòng Xoay 3D 360°', en: '3D Product Studio' },
                { id: 'disputes', vi: `Tranh Chấp & Escrow (${openDisputesCount})`, en: `Disputes & Escrow (${openDisputesCount})` },
                { id: 'seller', vi: 'Kênh Người Bán (6 Shop)', en: 'Seller Center' },
                { id: 'concurrency', vi: 'Flash Sale 5K RPS Lab', en: '5K RPS Lab' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`nm-nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => {
                  if (tab.id === 'seller' && activeMode !== 'seller') setActiveMode('seller');
                  setActiveTab(tab.id);
                }}
              >
                {tab.id === 'live' && <span className="nm-live-dot-sm" />}
                {tab[lang]}
              </button>
            ))}
          </div>
        </nav>
      </header>

      {/* MAIN CONTENT */}
      <main className="nm-container nm-main">
        {activeTab === 'mall' && (
          <>
            {/* HERO BENTO: LIVING WORLD MC BẢO TRÂM LIVE STUDIO + REAL-TIME FLASH SALE */}
            <section className="nm-hero-grid">
              <div className="nm-hero-left">
                {heroStageView === 'live-mc' ? (
                  <LiveHostStage3D
                    product={heroProduct}
                    colorway={heroColorway}
                    lang={lang}
                    variant="hero"
                    viewerCount={12840 + liveMessages.length * 17}
                    activeBeat={directorState.activeBeat}
                    autoCycle={directorState.autoCycle}
                    pickupTriggerSeq={pickupTriggerSeq}
                    danmakuItems={danmakuItems}
                    danmakuEnabled={danmakuEnabled}
                    soundEnabled={soundEnabled}
                    onSelectBeat={handleSelectLiveBeat}
                    onToggleAutoCycle={handleToggleAutoCycle}
                    onToggleDanmaku={() => setDanmakuEnabled((v) => !v)}
                    onToggleSound={handleToggleSound}
                    onSelectColorway={setHeroColorway}
                  />
                ) : (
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
                )}

                <div className="nm-hero-strip">
                  <div className="nm-hero-thumbs-row">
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
                    <div className="nm-stage-mode-switch" role="group" aria-label="Hero stage view">
                      <button
                        type="button"
                        className={`nm-traffic-btn ${heroStageView === 'live-mc' ? 'active' : ''}`}
                        onClick={() => setHeroStageView('live-mc')}
                      >
                        {lang === 'vi' ? 'MC Live 3D' : 'MC Live 3D'}
                      </button>
                      <button
                        type="button"
                        className={`nm-traffic-btn ${heroStageView === 'product-3d' ? 'active' : ''}`}
                        onClick={() => setHeroStageView('product-3d')}
                      >
                        {lang === 'vi' ? 'Xoay SP 360°' : '360° Lab'}
                      </button>
                    </div>
                  </div>
                  <div className="nm-hero-cta-row">
                    <div>
                      <div className="nm-hero-price-now">{formatMoney(heroProduct.priceVnd, currency)}</div>
                      <div className="nm-muted-xs">
                        {SHOP_MAP.get(heroProduct.shopId)?.name} · <IconStar size={11} /> {heroProduct.rating} · Ký quỹ Escrow 100%
                      </div>
                    </div>
                    <div className="nm-hero-btn-group">
                      <button type="button" className="nm-btn-live-sm" onClick={() => setActiveTab('live')}>
                        {lang === 'vi' ? 'Phòng Live Toàn Màn Hình' : 'Full Live Room'}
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

              {/* RIGHT: REAL-TIME FLASH SALE + LIVE RACE TICKER + STACKED VOUCHERS */}
              <div className="nm-hero-right">
                <div className="nm-flash-card">
                  <div className="nm-flash-head">
                    <div className="nm-flash-title">
                      <span className="nm-flash-bolt"><IconBolt size={15} /></span>
                      <strong>FLASH SALE REAL-TIME</strong>
                      <div className="nm-timer" aria-label="Flash sale countdown">
                        <span>{hh}</span>:<span>{mm}</span>:<span>{ss}</span>
                      </div>
                    </div>
                    <div className="nm-traffic-pills">
                      {(['off', 'normal', 'peak'] as const).map((tm) => (
                        <button
                          key={tm}
                          type="button"
                          className={`nm-traffic-btn ${flashTrafficMode === tm ? 'active' : ''}`}
                          onClick={() => setFlashTrafficMode(tm)}
                        >
                          {tm === 'off' ? 'Tĩnh' : tm === 'normal' ? 'Live' : 'Đỉnh 5K'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Real-Time Race Ticker */}
                  {liveTrafficEvents[0] && (
                    <div className="nm-mini-race-strip">
                      <span className={liveTrafficEvents[0].status === 200 ? 'nm-mini-emerald' : 'nm-mini-coral'}>
                        {liveTrafficEvents[0].status}
                      </span>
                      <span className="nm-race-ellipsis">{liveTrafficEvents[0].text}</span>
                    </div>
                  )}

                  <div className="nm-flash-list">
                    {flashDeals.map((deal) => {
                      const pct = Math.min(100, Math.round((deal.flashSaleSold / Math.max(1, deal.flashSaleQuota)) * 100));
                      const disc = getDiscountPercent(deal.priceVnd, deal.originalPriceVnd);
                      const rem = Math.max(0, deal.flashSaleQuota - deal.flashSaleSold);
                      return (
                        <div key={deal.id} className="nm-flash-row">
                          <div className="nm-flash-mini-art" onClick={() => selectHeroProduct(deal)}>
                            <ProductArtwork product={deal} />
                          </div>
                          <div className="nm-flash-info">
                            <div className="nm-flash-name" onClick={() => selectHeroProduct(deal)}>
                              {deal.shortName[lang]}
                            </div>
                            <div className="nm-flash-price-line">
                              <strong>{formatMoney(deal.priceVnd, currency)}</strong>
                              <span className="nm-flash-tag">-{disc}%</span>
                              <span className="nm-muted-xs">v{deal.rowVersion}</span>
                            </div>
                            <div className="nm-progress-bar">
                              <div className="nm-progress-fill" style={{ width: `${pct}%` }} />
                              <span>
                                {rem > 0
                                  ? `Đã bán ${deal.flashSaleSold}/${deal.flashSaleQuota} · Còn ${rem}`
                                  : 'CHÁY HÀNG (409)'}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="nm-btn-primary-sm"
                            disabled={rem === 0}
                            onClick={() => addToCart(deal, deal.colorways[0], deal.sizes?.[2], 1, false)}
                          >
                            {lang === 'vi' ? 'Giữ Suất' : 'Hold'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="nm-voucher-strip-card">
                  <div className="nm-voucher-strip-head">
                    <strong>{lang === 'vi' ? 'Xếp Tầng Voucher: Shop -10% + FreeShip -35K + Xu' : 'Stacked: Shop -10% + FreeShip -35K + Coins'}</strong>
                    <span className="nm-tag-emerald">409 Idem Guard</span>
                  </div>
                  <div className="nm-voucher-pills">
                    {VOUCHERS.filter((v) =>
                      ['SHOP-VIP-10PCT', 'NOVA-MEGA-10PCT', 'FREESHIP-PLATFORM-35K', 'NOVA-LIVE-250K'].includes(v.code),
                    ).map((v) => {
                      const claimed = claimedVouchers.has(v.code);
                      return (
                        <button
                          key={v.code}
                          type="button"
                          className={`nm-v-chip ${claimed ? 'claimed' : ''}`}
                          onClick={() => {
                            setClaimedVouchers((prev) => new Set(prev).add(v.code));
                            if (v.layer === 'shop') {
                              setShopVouchers((prev) => ({
                                ...prev,
                                'shop-audio': v.code,
                                'shop-sport': v.code,
                                [heroProduct.shopId]: v.code,
                              }));
                            }
                            if (v.layer === 'platform') setPlatformVoucher(v.code);
                            if (v.layer === 'freeship') setFreeshipVoucher(v.code);
                            liveStudioAudio.playCue('add-to-cart');
                            showToast(`Đã lưu & xếp tầng mã ${v.code} vào giỏ hàng!`);
                          }}
                        >
                          <div className="nm-v-title">{v.title[lang]}</div>
                          <div className="nm-v-sub">
                            {v.subtitle[lang]} ·{' '}
                            <strong>
                              {claimed ? (
                                <>
                                  <IconCheck size={10} /> Đã lưu
                                </>
                              ) : (
                                'Lưu mã'
                              )}
                            </strong>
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

            {/* PRODUCT GRID */}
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
                        <span className="nm-stars">
                          <IconStar size={11} /> {p.rating.toFixed(1)}
                        </span>
                        <span>Đã bán {(p.soldCount / 1000).toFixed(1)}k</span>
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
            liveTrafficEvents={liveTrafficEvents}
            claimedVouchers={claimedVouchers}
            activeBeat={directorState.activeBeat}
            autoCycle={directorState.autoCycle}
            pickupTriggerSeq={pickupTriggerSeq}
            danmakuItems={danmakuItems}
            danmakuEnabled={danmakuEnabled}
            soundEnabled={soundEnabled}
            activeCampaigns={activeCampaigns}
            onSelectBeat={handleSelectLiveBeat}
            onToggleAutoCycle={handleToggleAutoCycle}
            onToggleDanmaku={() => setDanmakuEnabled((v) => !v)}
            onToggleSound={handleToggleSound}
            onSelectProduct={(p) => selectHeroProduct(p)}
            onSelectColorway={setHeroColorway}
            onSendChat={handleSendLiveChat}
            onQuickBuy={(p) => addToCart(p, heroColorway, p.sizes?.[2], 1, true)}
            onClaimLiveVoucher={() => {
              setClaimedVouchers((prev) => new Set(prev).add('NOVA-LIVE-250K'));
              setPlatformVoucher('NOVA-LIVE-250K');
              liveStudioAudio.playCue('add-to-cart');
              showToast('Đã lưu & áp mã LIVE độc quyền NOVA-LIVE-250K!');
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
                <label>{lang === 'vi' ? 'Chọn sản phẩm trưng bày 3D:' : 'Switch 3D Product:'}</label>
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
                  <li key={s.en}>
                    <IconCheck size={12} /> {s[lang]}
                  </li>
                ))}
              </ul>
              <div className="nm-detail-actions">
                <button type="button" className="nm-btn-secondary" onClick={() => setHeroExploded((v) => !v)}>
                  {heroExploded ? 'Gom Khối 3D' : 'Tách Lớp Linh Kiện'}
                </button>
                <button
                  type="button"
                  className="nm-btn-primary"
                  onClick={() => addToCart(heroProduct, heroColorway, heroProduct.sizes?.[2], 1, true)}
                >
                  Chốt Đơn Ngay
                </button>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'disputes' && (
          <DisputeCenterView
            lang={lang}
            currency={currency}
            currentUser={currentUser}
            activeMode={activeMode}
            orders={orders}
            disputes={disputes}
            prefillSubOrderId={prefillDisputeSubId}
            onSwitchMode={(mode) => switchRoleMode(mode, true)}
            onRequireLogin={(reason) => {
              setAuthPromptReason(reason);
              setAuthModalOpen(true);
            }}
            onOpenDispute={handleOpenDispute}
            onSellerRespond={handleSellerDisputeAction}
            onBuyerAcceptPartial={handleBuyerAcceptPartial}
            onBuyerEscalate={handleBuyerEscalate}
            onArbiterVerdict={handleArbiterVerdict}
          />
        )}

        {activeTab === 'seller' && (
          <SellerCenterView
            lang={lang}
            currency={currency}
            products={products}
            orders={orders}
            disputes={disputes}
            activeCampaigns={activeCampaigns}
            onRestockSku={handleRestockSku}
            onAdvanceOrderFulfillment={handleAdvanceSubOrder}
            onPublishNewProduct={handlePublishNewProduct}
            onLaunchFlashSaleCampaign={handleLaunchFlashSaleCampaign}
            onWatchLiveBroadcast={() => {
              setActiveMode('buyer');
              setActiveTab('live');
            }}
            onJumpToDisputes={() => {
              setActiveMode('seller');
              setActiveTab('disputes');
            }}
          />
        )}

        {activeTab === 'concurrency' && <ConcurrencyLabView lang={lang} products={products} />}
      </main>

      <footer className="nm-footer">
        <div className="nm-container nm-footer-inner">
          <div>
            <strong>NovaMart Live v5.0 Enterprise</strong> — Sàn TMĐT Đa Gian Hàng &amp; MC 3D Live Studio (.NET 10 + React 19 + Three.js)
          </div>
          <div className="nm-muted-xs">
            MC Pickup Choreography · Floating Danmaku · Multi-Voucher Stacking + 409 Idem · Seller Flash Campaigns · Web Audio Foley
          </div>
        </div>
      </footer>

      {/* MODALS */}
      <AuthModal
        open={authModalOpen}
        lang={lang}
        currency={currency}
        accounts={accounts}
        promptReason={authPromptReason}
        onClose={() => setAuthModalOpen(false)}
        onLoginSuccess={(acc) => {
          setCurrentUserId(acc.id);
          setActiveMode(acc.role);
          if (acc.role === 'seller') setActiveTab('seller');
          else if (acc.role === 'arbiter') setActiveTab('disputes');
          showToast(`Chào mừng ${acc.fullName} (${acc.tierLabel[lang]})!`);
        }}
        onRegisterSuccess={(acc) => {
          setAccounts((prev) => [acc, ...prev]);
          setCurrentUserId(acc.id);
          setActiveMode(acc.role);
          if (acc.role === 'seller') setActiveTab('seller');
          showToast(`Tạo tài khoản ${acc.fullName} thành công! Tặng 6.000.000₫ Ví Demo.`);
        }}
      />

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
          showToast('Đã đăng đánh giá xác thực!');
        }}
      />

      <CartCheckoutModal
        open={cartOpen}
        lang={lang}
        currency={currency}
        currentUser={currentUser}
        items={cart}
        holdTokens={holdTokens}
        claimedVouchers={claimedVouchers}
        shopVouchers={shopVouchers}
        platformVoucher={platformVoucher}
        freeshipVoucher={freeshipVoucher}
        useNovaXu={useNovaXu}
        availableNovaXu={currentUser?.novaXu ?? 0}
        checkoutNonce={checkoutNonce}
        idempotencyGuardNotice={idemGuardNotice}
        onClose={() => setCartOpen(false)}
        onRequireLogin={(reason) => {
          setCartOpen(false);
          setAuthPromptReason(reason);
          setAuthModalOpen(true);
        }}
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
        onAdvanceSubOrder={handleAdvanceSubOrder}
        onConfirmReceivedReleaseEscrow={(_orderGroupId, subOrderId) => {
          syncSubOrderEscrow(subOrderId, 'RELEASED_TO_SELLER');
          liveStudioAudio.playCue('dispute-resolved');
          showToast('Đã xác nhận nhận hàng hài lòng — Tiền Ký Quỹ Escrow đã giải ngân cho Shop!');
        }}
        onOpenDisputeForSubOrder={(subOrderId) => {
          setPrefillDisputeSubId(subOrderId);
          setActiveMode('buyer');
          setActiveTab('disputes');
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
