import { useMemo, useState } from 'react';
import { SHOPS, VOUCHERS } from '../engine/catalogData';
import {
  buildVietQrPayload,
  calculateCartQuote,
  formatMoney,
  generateDeterministicQrMatrix,
} from '../engine/marketplaceEngine';
import type {
  CartItem,
  Currency,
  Lang,
  OrderGroup,
  OrderStage,
  ShopProfile,
} from '../engine/types';

interface CartDrawerProps {
  readonly open: boolean;
  readonly lang: Lang;
  readonly currency: Currency;
  readonly items: readonly CartItem[];
  readonly claimedVouchers: ReadonlySet<string>;
  readonly shopVouchers: Readonly<Record<string, string>>;
  readonly platformVoucher: string | null;
  readonly freeshipVoucher: string | null;
  readonly useNovaXu: boolean;
  readonly availableNovaXu: number;
  readonly onClose: () => void;
  readonly onToggleItem: (key: string) => void;
  readonly onUpdateQty: (key: string, delta: number) => void;
  readonly onRemoveItem: (key: string) => void;
  readonly onSelectShopVoucher: (shopId: string, code: string) => void;
  readonly onSelectPlatformVoucher: (code: string | null) => void;
  readonly onSelectFreeshipVoucher: (code: string | null) => void;
  readonly onToggleNovaXu: () => void;
  readonly onConfirmOrder: (payload: {
    customerName: string;
    address: string;
    paymentMethod: 'VIETQR' | 'COD' | 'NOVAPAY';
    quoteGrandTotalVnd: number;
    quoteSavingsVnd: number;
    vietQrPayload: string;
  }) => void;
}

const SHOP_BY_ID = new Map<string, ShopProfile>(SHOPS.map((s) => [s.id, s]));

export function CartCheckoutModal({
  open,
  lang,
  currency,
  items,
  claimedVouchers,
  shopVouchers,
  platformVoucher,
  freeshipVoucher,
  useNovaXu,
  availableNovaXu,
  onClose,
  onToggleItem,
  onUpdateQty,
  onRemoveItem,
  onSelectShopVoucher,
  onSelectPlatformVoucher,
  onSelectFreeshipVoucher,
  onToggleNovaXu,
  onConfirmOrder,
}: CartDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout'>('cart');
  const [customerName, setCustomerName] = useState('Trương Văn Tình');
  const [address, setAddress] = useState('Quận 1, TP. Hồ Chí Minh — Giao nhanh 2H');
  const [paymentMethod, setPaymentMethod] = useState<'VIETQR' | 'COD' | 'NOVAPAY'>('VIETQR');
  const [copiedQr, setCopiedQr] = useState(false);

  const selectedItems = useMemo(() => items.filter((i) => i.selected), [items]);

  const quote = useMemo(
    () =>
      calculateCartQuote({
        lines: selectedItems.map((i) => ({
          shopId: i.shopId,
          productId: i.productId,
          unitPriceVnd: i.unitPriceVnd,
          quantity: i.quantity,
          shippingFeeVnd: i.shippingFeeVnd,
        })),
        shopVoucherIds: shopVouchers,
        platformVoucherId: platformVoucher,
        freeshipVoucherId: freeshipVoucher,
        useNovaXu,
        availableNovaXu,
      }),
    [selectedItems, shopVouchers, platformVoucher, freeshipVoucher, useNovaXu, availableNovaXu],
  );

  const groupedByShop = useMemo(() => {
    const map = new Map<string, CartItem[]>();
    for (const item of items) {
      const arr = map.get(item.shopId);
      if (arr) arr.push(item);
      else map.set(item.shopId, [item]);
    }
    return Array.from(map.entries());
  }, [items]);

  const previewOrderCode = `NM${String(items.length).padStart(2, '0')}${String(quote.grandTotalVnd % 9999).padStart(4, '0')}`;
  const vietQrPayload = useMemo(
    () => buildVietQrPayload('970436', '1029876543', quote.grandTotalVnd, previewOrderCode),
    [quote.grandTotalVnd, previewOrderCode],
  );
  const qrMatrix = useMemo(() => generateDeterministicQrMatrix(vietQrPayload, 21), [vietQrPayload]);

  if (!open) return null;

  const platformVouchers = VOUCHERS.filter((v) => v.layer === 'platform');
  const freeshipVouchers = VOUCHERS.filter((v) => v.layer === 'freeship');

  return (
    <div className="nm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Cart and Checkout">
      <div className="nm-drawer">
        <div className="nm-drawer-head">
          <div>
            <h3>
              {step === 'cart'
                ? lang === 'vi'
                  ? `Giỏ Hàng Đa Gian Hàng (${items.length})`
                  : `Multi-Seller Cart (${items.length})`
                : lang === 'vi'
                  ? 'Thanh Toán & VietQR NAPAS247'
                  : 'Checkout & VietQR Settlement'}
            </h3>
            <p className="nm-muted-xs">
              {lang === 'vi'
                ? 'Xếp tầng 3 lớp: Voucher Shop + Voucher Sàn + Freeship Xtra + NovaXu'
                : '3-Layer Stacking: Shop + Platform + Freeship Xtra + NovaXu'}
            </p>
          </div>
          <button type="button" className="nm-icon-close" onClick={() => { setStep('cart'); onClose(); }}>
            ✕
          </button>
        </div>

        <div className="nm-drawer-body">
          {items.length === 0 ? (
            <div className="nm-empty-state">
              <p>{lang === 'vi' ? 'Giỏ hàng đang trống. Hãy săn ngay 1 deal Flash Sale!' : 'Your cart is empty. Grab a Flash Sale deal!'}</p>
            </div>
          ) : step === 'cart' ? (
            <>
              {groupedByShop.map(([shopId, shopItems]) => {
                const shop = SHOP_BY_ID.get(shopId);
                const availShopVouchers = VOUCHERS.filter((v) => v.layer === 'shop' && v.shopId === shopId);
                const selectedShopV = shopVouchers[shopId] ?? '';
                return (
                  <div key={shopId} className="nm-cart-shop-card">
                    <div className="nm-cart-shop-head">
                      <span className="nm-mall-tag">{shop?.isMall ? 'MALL' : 'SHOP+'}</span>
                      <strong>{shop?.name ?? shopId}</strong>
                      <span className="nm-shop-city">{shop?.city}</span>
                    </div>

                    {shopItems.map((it) => (
                      <div key={it.key} className="nm-cart-line">
                        <input
                          type="checkbox"
                          checked={it.selected}
                          onChange={() => onToggleItem(it.key)}
                          aria-label={it.variantLabel}
                        />
                        <span className="nm-cart-swatch" style={{ background: it.colorHex }} />
                        <div className="nm-cart-info">
                          <div className="nm-cart-title">{it.variantLabel}</div>
                          <div className="nm-cart-price-row">
                            <span className="nm-price-now">{formatMoney(it.unitPriceVnd, currency)}</span>
                            <span className="nm-price-old">{formatMoney(it.originalPriceVnd, currency)}</span>
                          </div>
                        </div>
                        <div className="nm-qty-ctrl">
                          <button type="button" onClick={() => onUpdateQty(it.key, -1)}>-</button>
                          <span>{it.quantity}</span>
                          <button type="button" onClick={() => onUpdateQty(it.key, 1)}>+</button>
                        </div>
                        <button type="button" className="nm-del-btn" onClick={() => onRemoveItem(it.key)} title="Remove">
                          ✕
                        </button>
                      </div>
                    ))}

                    {availShopVouchers.length > 0 && (
                      <div className="nm-shop-voucher-row">
                        <span className="nm-tag-coral">{lang === 'vi' ? 'Voucher Shop' : 'Shop Voucher'}</span>
                        <select
                          value={selectedShopV}
                          onChange={(e) => onSelectShopVoucher(shopId, e.target.value)}
                          className="nm-select-sm"
                        >
                          <option value="">{lang === 'vi' ? '-- Không chọn --' : '-- None --'}</option>
                          {availShopVouchers.map((v) => (
                            <option key={v.code} value={v.code}>
                              {v.title[lang]} ({v.subtitle[lang]})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Layer 2 & 3 Vouchers + NovaXu */}
              <div className="nm-voucher-stack-box">
                <h4>{lang === 'vi' ? 'Xếp Tầng Mã Giảm Giá Toàn Sàn' : 'Platform & Freeship Stacking'}</h4>
                <div className="nm-stack-row">
                  <label>{lang === 'vi' ? 'Voucher Sàn NovaMart' : 'Platform Voucher'}</label>
                  <select
                    value={platformVoucher ?? ''}
                    onChange={(e) => onSelectPlatformVoucher(e.target.value || null)}
                    className="nm-select-sm"
                  >
                    <option value="">{lang === 'vi' ? '-- Chọn mã sàn --' : '-- Select voucher --'}</option>
                    {platformVouchers.map((v) => (
                      <option key={v.code} value={v.code}>
                        {v.title[lang]} {claimedVouchers.has(v.code) ? '✓' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="nm-stack-row">
                  <label>{lang === 'vi' ? 'Mã Freeship Xtra' : 'Freeship Voucher'}</label>
                  <select
                    value={freeshipVoucher ?? ''}
                    onChange={(e) => onSelectFreeshipVoucher(e.target.value || null)}
                    className="nm-select-sm"
                  >
                    <option value="">{lang === 'vi' ? '-- Chọn Freeship --' : '-- Select freeship --'}</option>
                    {freeshipVouchers.map((v) => (
                      <option key={v.code} value={v.code}>
                        {v.title[lang]}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="nm-xu-toggle">
                  <input type="checkbox" checked={useNovaXu} onChange={onToggleNovaXu} />
                  <span>
                    {lang === 'vi'
                      ? `Dùng ${availableNovaXu.toLocaleString('vi-VN')} NovaXu (tối đa 20% đơn)`
                      : `Redeem ${availableNovaXu.toLocaleString('en-US')} NovaXu (max 20%)`}
                  </span>
                  <strong>-{formatMoney(quote.novaXuDiscountVnd, currency)}</strong>
                </label>
              </div>
            </>
          ) : (
            <div className="nm-checkout-panel">
              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Người nhận hàng' : 'Recipient'}</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="nm-input"
                />
              </div>
              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Địa chỉ giao hàng' : 'Delivery Address'}</label>
                <select value={address} onChange={(e) => setAddress(e.target.value)} className="nm-input">
                  <option value="Quận 1, TP. Hồ Chí Minh — Giao nhanh 2H">Quận 1, TP. Hồ Chí Minh — Giao nhanh 2H</option>
                  <option value="TP. Thủ Đức, TP.HCM — Giao tiêu chuẩn">TP. Thủ Đức, TP.HCM — Giao tiêu chuẩn</option>
                  <option value="Quận Cầu Giấy, Hà Nội — Chuyển phát nhanh">Quận Cầu Giấy, Hà Nội — Chuyển phát nhanh</option>
                  <option value="Quận Hải Châu, Đà Nẵng — Giao 24H">Quận Hải Châu, Đà Nẵng — Giao 24H</option>
                </select>
              </div>

              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Phương thức thanh toán' : 'Payment Method'}</label>
                <div className="nm-pay-tabs">
                  {(['VIETQR', 'NOVAPAY', 'COD'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`nm-pay-btn ${paymentMethod === m ? 'active' : ''}`}
                      onClick={() => setPaymentMethod(m)}
                    >
                      {m === 'VIETQR' ? 'VietQR 24/7' : m === 'NOVAPAY' ? 'Ví NovaPay' : 'COD Nhận Hàng'}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === 'VIETQR' && (
                <div className="nm-vietqr-box">
                  <svg viewBox="0 0 21 21" className="nm-qr-svg" aria-label="VietQR Matrix">
                    <rect width="21" height="21" fill="#FFFFFF" />
                    {qrMatrix.map((row, y) =>
                      row.map((on, x) =>
                        on ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#0F172A" /> : null,
                      ),
                    )}
                  </svg>
                  <div className="nm-vietqr-meta">
                    <div className="nm-tag-emerald">EMVCo · NAPAS247 CRC16-CCITT</div>
                    <div>Vietcombank · <strong>1029876543</strong></div>
                    <div>{lang === 'vi' ? 'Số tiền:' : 'Amount:'} <strong>{formatMoney(quote.grandTotalVnd, currency)}</strong></div>
                    <div>{lang === 'vi' ? 'Nội dung CK:' : 'Memo:'} <code>NM {previewOrderCode}</code></div>
                    <button
                      type="button"
                      className="nm-btn-outline-sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(vietQrPayload).catch(() => {});
                        setCopiedQr(true);
                        window.setTimeout(() => setCopiedQr(false), 1800);
                      }}
                    >
                      {copiedQr
                        ? lang === 'vi' ? 'Đã chép mã VietQR!' : 'Copied VietQR!'
                        : lang === 'vi' ? 'Chép chuỗi VietQR' : 'Copy VietQR String'}
                    </button>
                  </div>
                </div>
              )}

              <div className="nm-split-notice">
                {lang === 'vi'
                  ? `Đơn hàng sẽ tự động tách thành ${quote.shops.length} đơn con theo từng Shop kèm mã vận đơn riêng và khóa chống gửi đúp Idempotency-Key.`
                  : `Order splits automatically into ${quote.shops.length} per-shop sub-orders with individual tracking IDs & Idempotency-Key 409 protection.`}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Breakdown Footer */}
        <div className="nm-drawer-foot">
          <div className="nm-summary-grid">
            <span>{lang === 'vi' ? 'Tạm tính hàng hóa' : 'Merchandise'}</span>
            <span>{formatMoney(quote.merchandiseSubtotalVnd, currency)}</span>
            <span>{lang === 'vi' ? 'Phí vận chuyển' : 'Shipping'}</span>
            <span>{formatMoney(quote.shippingSubtotalVnd, currency)}</span>
            <span className="nm-save-line">{lang === 'vi' ? 'Tổng tiết kiệm (3 tầng + Xu)' : 'Total Savings'}</span>
            <span className="nm-save-line">-{formatMoney(quote.totalSavingsVnd, currency)}</span>
            <strong className="nm-grand-label">{lang === 'vi' ? 'Tổng thanh toán' : 'Grand Total'}</strong>
            <strong className="nm-grand-val">{formatMoney(quote.grandTotalVnd, currency)}</strong>
          </div>

          <div className="nm-foot-actions">
            {step === 'checkout' && (
              <button type="button" className="nm-btn-secondary" onClick={() => setStep('cart')}>
                {lang === 'vi' ? 'Quay lại giỏ' : 'Back to Cart'}
              </button>
            )}
            {step === 'cart' ? (
              <button
                type="button"
                className="nm-btn-primary nm-btn-grow"
                disabled={selectedItems.length === 0}
                onClick={() => setStep('checkout')}
              >
                {lang === 'vi'
                  ? `Mua Hàng (${selectedItems.length} SP · ${quote.shops.length} Shop)`
                  : `Checkout (${selectedItems.length} items)`}
              </button>
            ) : (
              <button
                type="button"
                className="nm-btn-primary nm-btn-grow"
                disabled={selectedItems.length === 0}
                onClick={() => {
                  onConfirmOrder({
                    customerName,
                    address,
                    paymentMethod,
                    quoteGrandTotalVnd: quote.grandTotalVnd,
                    quoteSavingsVnd: quote.totalSavingsVnd,
                    vietQrPayload,
                  });
                  setStep('cart');
                }}
              >
                {lang === 'vi' ? 'Xác Nhận Đặt Hàng Ngay' : 'Place Multi-Shop Order'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const STAGE_LABELS: readonly { vi: string; en: string }[] = [
  { vi: 'Đã xác nhận', en: 'Confirmed' },
  { vi: 'Shop đang gói hàng', en: 'Packing' },
  { vi: 'Kho phân loại HCM', en: 'Sorting Hub' },
  { vi: 'Shipper đang giao', en: 'Out for Delivery' },
  { vi: 'Giao thành công', en: 'Delivered' },
];

export function OrdersModal({
  open,
  lang,
  currency,
  orders,
  onClose,
  onAdvanceSubOrder,
}: {
  readonly open: boolean;
  readonly lang: Lang;
  readonly currency: Currency;
  readonly orders: readonly OrderGroup[];
  readonly onClose: () => void;
  readonly onAdvanceSubOrder: (orderGroupId: string, subOrderId: string) => void;
}) {
  if (!open) return null;
  return (
    <div className="nm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Order Tracker">
      <div className="nm-drawer">
        <div className="nm-drawer-head">
          <div>
            <h3>{lang === 'vi' ? `Đơn Hàng Của Tôi (${orders.length})` : `My Multi-Shop Orders (${orders.length})`}</h3>
            <p className="nm-muted-xs">
              {lang === 'vi' ? 'Theo dõi hành trình từng đơn con theo gian hàng' : 'Track per-shop sub-order fulfillment live'}
            </p>
          </div>
          <button type="button" className="nm-icon-close" onClick={onClose}>✕</button>
        </div>
        <div className="nm-drawer-body">
          {orders.length === 0 ? (
            <div className="nm-empty-state">
              <p>{lang === 'vi' ? 'Chưa có đơn hàng nào. Đặt thử đơn trong giỏ hàng để xem tự động tách đơn theo Shop!' : 'No orders yet. Checkout from the cart to inspect multi-shop order splitting!'}</p>
            </div>
          ) : (
            orders.map((ord) => (
              <div key={ord.orderGroupId} className="nm-order-card">
                <div className="nm-order-head">
                  <div>
                    <strong>#{ord.orderGroupId}</strong> · <span>{ord.paymentMethod}</span>
                    <div className="nm-muted-xs">{ord.createdAt} · {ord.address}</div>
                  </div>
                  <div className="nm-order-total">
                    <strong>{formatMoney(ord.grandTotalVnd, currency)}</strong>
                    <div className="nm-save-xs">-{formatMoney(ord.totalSavingsVnd, currency)}</div>
                  </div>
                </div>
                {ord.subOrders.map((sub) => (
                  <div key={sub.subOrderId} className="nm-suborder-box">
                    <div className="nm-suborder-top">
                      <strong>{sub.shopName}</strong>
                      <code>{sub.trackingCode}</code>
                    </div>
                    <div className="nm-stage-track">
                      {STAGE_LABELS.map((st, idx) => (
                        <div key={st.en} className={`nm-stage-step ${idx <= sub.stage ? 'done' : ''}`}>
                          <span className="nm-stage-dot" />
                          <span>{st[lang]}</span>
                        </div>
                      ))}
                    </div>
                    <div className="nm-suborder-foot">
                      <span>{sub.items.map((x) => `${x.name[lang]} ×${x.quantity}`).join(', ')}</span>
                      {sub.stage < 4 ? (
                        <button
                          type="button"
                          className="nm-btn-outline-sm"
                          onClick={() => onAdvanceSubOrder(ord.orderGroupId, sub.subOrderId)}
                        >
                          {lang === 'vi' ? 'Mô phỏng bước giao tiếp →' : 'Advance Stage →'}
                        </button>
                      ) : (
                        <span className="nm-tag-emerald">{lang === 'vi' ? 'Hoàn tất ✓' : 'Delivered ✓'}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export type { OrderStage };
