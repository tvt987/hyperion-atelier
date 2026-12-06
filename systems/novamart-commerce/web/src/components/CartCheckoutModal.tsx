import { useEffect, useMemo, useState } from 'react';
import {
  SHIPPING_SURCHARGE_VND,
  VN_PROVINCES,
  validateCheckoutPersonalInfo,
} from '../engine/accountAndDisputeEngine';
import { SHOPS, VOUCHERS } from '../engine/catalogData';
import {
  buildVietQrPayload,
  calculateCartQuote,
  formatMoney,
  generateDeterministicQrMatrix,
} from '../engine/marketplaceEngine';
import {
  buildLineByLineDiscountBreakdown,
  generateCheckoutIdempotencyToken,
} from '../engines/v5CommerceEngine';
import { IconCheck, IconClose } from './StudioIcons';
import type {
  CartItem,
  CheckoutPersonalForm,
  Currency,
  FlashHoldToken,
  Lang,
  OrderGroup,
  OrderStage,
  ShippingSpeed,
  ShopProfile,
  UserAccount,
} from '../engine/types';

interface CartDrawerProps {
  readonly open: boolean;
  readonly lang: Lang;
  readonly currency: Currency;
  readonly currentUser: UserAccount | null;
  readonly items: readonly CartItem[];
  readonly holdTokens: readonly FlashHoldToken[];
  readonly claimedVouchers: ReadonlySet<string>;
  readonly shopVouchers: Readonly<Record<string, string>>;
  readonly platformVoucher: string | null;
  readonly freeshipVoucher: string | null;
  readonly useNovaXu: boolean;
  readonly availableNovaXu: number;
  readonly checkoutNonce: number;
  readonly idempotencyGuardNotice?: string | null;
  readonly onClose: () => void;
  readonly onRequireLogin: (reason: string) => void;
  readonly onToggleItem: (key: string) => void;
  readonly onUpdateQty: (key: string, delta: number) => void;
  readonly onRemoveItem: (key: string) => void;
  readonly onSelectShopVoucher: (shopId: string, code: string) => void;
  readonly onSelectPlatformVoucher: (code: string | null) => void;
  readonly onSelectFreeshipVoucher: (code: string | null) => void;
  readonly onToggleNovaXu: () => void;
  readonly onConfirmOrder: (payload: {
    form: CheckoutPersonalForm;
    quoteGrandTotalVnd: number;
    quoteSavingsVnd: number;
    vietQrPayload: string;
    idempotencyToken: string;
  }) => void;
}

const SHOP_BY_ID = new Map<string, ShopProfile>(SHOPS.map((s) => [s.id, s]));

function makeDefaultForm(user: UserAccount | null): CheckoutPersonalForm {
  const addr = user?.savedAddresses[0];
  return {
    fullName: user?.fullName ?? '',
    phoneVn: user?.phoneVn ?? '',
    email: user?.email ?? '',
    province: addr?.province ?? 'TP. Hồ Chí Minh',
    district: addr?.district ?? 'Quận 1',
    streetAddress: addr?.street ?? '',
    shipperNote: '',
    shippingSpeed: 'standard',
    requireVatInvoice: false,
    companyName: '',
    taxCode: '',
    paymentMethod: 'VIETQR',
    cardNumber: '',
    cardExpiry: '',
    cardCvv: '',
    cardHolder: user?.fullName?.toUpperCase() ?? '',
  };
}

export function CartCheckoutModal({
  open,
  lang,
  currency,
  currentUser,
  items,
  holdTokens,
  claimedVouchers,
  shopVouchers,
  platformVoucher,
  freeshipVoucher,
  useNovaXu,
  availableNovaXu,
  checkoutNonce,
  idempotencyGuardNotice,
  onClose,
  onRequireLogin,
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
  const [form, setForm] = useState<CheckoutPersonalForm>(() => makeDefaultForm(currentUser));
  const [fieldErrors, setFieldErrors] = useState<Readonly<Record<string, string>>>({});
  const [copiedQr, setCopiedQr] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setForm((prev) => ({
        ...prev,
        fullName: prev.fullName || currentUser.fullName,
        phoneVn: prev.phoneVn || currentUser.phoneVn,
        email: prev.email || currentUser.email,
        streetAddress: prev.streetAddress || currentUser.savedAddresses[0]?.street || '',
        province: currentUser.savedAddresses[0]?.province || prev.province,
        district: currentUser.savedAddresses[0]?.district || prev.district,
        cardHolder: prev.cardHolder || currentUser.fullName.toUpperCase(),
      }));
    }
  }, [currentUser]);

  const selectedItems = useMemo(() => items.filter((i) => i.selected), [items]);

  const speedDelta = SHIPPING_SURCHARGE_VND[form.shippingSpeed];

  const quote = useMemo(
    () =>
      calculateCartQuote({
        lines: selectedItems.map((i) => ({
          shopId: i.shopId,
          productId: i.productId,
          unitPriceVnd: i.unitPriceVnd,
          quantity: i.quantity,
          shippingFeeVnd: Math.max(12_000, i.shippingFeeVnd + speedDelta),
        })),
        shopVoucherIds: shopVouchers,
        platformVoucherId: platformVoucher,
        freeshipVoucherId: freeshipVoucher,
        useNovaXu,
        availableNovaXu,
      }),
    [selectedItems, speedDelta, shopVouchers, platformVoucher, freeshipVoucher, useNovaXu, availableNovaXu],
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

  const discountLines = useMemo(
    () =>
      buildLineByLineDiscountBreakdown({
        quote,
        platformVoucherCode: platformVoucher,
        freeshipVoucherCode: freeshipVoucher,
        useNovaXu,
        lang,
      }),
    [quote, platformVoucher, freeshipVoucher, useNovaXu, lang],
  );

  const checkoutIdempotencyToken = useMemo(() => {
    const cartSig = selectedItems.map((i) => `${i.productId}:${i.quantity}`).sort().join(',');
    const voucherCodes = [
      ...Object.values(shopVouchers),
      ...(platformVoucher ? [platformVoucher] : []),
      ...(freeshipVoucher ? [freeshipVoucher] : []),
    ];
    return generateCheckoutIdempotencyToken({
      buyerEmail: currentUser?.email ?? 'guest@novamart.vn',
      cartSignature: cartSig,
      grandTotalVnd: quote.grandTotalVnd,
      voucherCodes,
      nonce: checkoutNonce,
    });
  }, [selectedItems, shopVouchers, platformVoucher, freeshipVoucher, currentUser?.email, quote.grandTotalVnd, checkoutNonce]);

  if (!open) return null;

  const platformVouchers = VOUCHERS.filter((v) => v.layer === 'platform');
  const freeshipVouchers = VOUCHERS.filter((v) => v.layer === 'freeship');
  const districts = VN_PROVINCES[form.province] ?? ['Quận 1'];

  const handleProceedToCheckout = () => {
    if (!currentUser) {
      onRequireLogin(
        lang === 'vi'
          ? 'Vui lòng đăng nhập tài khoản để nhập thông tin giao hàng, áp Ví NovaPay & bảo vệ Ký Quỹ Escrow.'
          : 'Sign in required to enter delivery details & protect payment with Platform Escrow.',
      );
      return;
    }
    setFieldErrors({});
    setStep('checkout');
  };

  const handleSubmitOrder = () => {
    if (!currentUser) {
      onRequireLogin('Vui lòng đăng nhập trước khi đặt hàng.');
      return;
    }
    const validation = validateCheckoutPersonalInfo(
      form,
      quote.grandTotalVnd,
      currentUser.novaPayBalanceVnd,
      lang,
    );
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      return;
    }
    setFieldErrors({});
    onConfirmOrder({
      form,
      quoteGrandTotalVnd: quote.grandTotalVnd,
      quoteSavingsVnd: quote.totalSavingsVnd,
      vietQrPayload,
      idempotencyToken: checkoutIdempotencyToken,
    });
    setStep('cart');
  };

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
                  ? 'Thông Tin Cá Nhân & Thanh Toán Ký Quỹ Escrow'
                  : 'Personal Delivery Info & Escrow Checkout'}
            </h3>
            <p className="nm-muted-xs">
              {lang === 'vi'
                ? 'Xếp tầng 3 lớp Voucher + Giữ tiền Ký Quỹ Escrow an toàn 100%'
                : '3-Layer Voucher Stacking + 100% Platform Escrow Buyer Protection'}
            </p>
          </div>
          <button
            type="button"
            className="nm-icon-close"
            aria-label="Close"
            onClick={() => {
              setStep('cart');
              onClose();
            }}
          >
            <IconClose />
          </button>
        </div>

        <div className="nm-drawer-body">
          {/* Active Flash Sale Hold Token Banner */}
          {holdTokens.length > 0 && (
            <div className="nm-hold-banner">
              <strong>
                {lang === 'vi'
                  ? `Đã khóa ${holdTokens.length} suất Flash Sale (Optimistic Lock):`
                  : `Active Flash Sale Hold (${holdTokens.length}):`}
              </strong>{' '}
              <code>{holdTokens[0].tokenCode}</code> · RowVersion v{holdTokens[0].rowVersion} (giữ suất 05:00)
            </div>
          )}

          {items.length === 0 ? (
            <div className="nm-empty-state">
              <p>
                {lang === 'vi'
                  ? 'Giỏ hàng đang trống. Hãy săn ngay 1 deal Flash Sale!'
                  : 'Your cart is empty. Grab a Flash Sale deal!'}
              </p>
            </div>
          ) : step === 'cart' ? (
            <>
              {!currentUser && (
                <div className="nm-auth-warning-strip">
                  <span>
                    {lang === 'vi'
                      ? 'Bạn đang xem với tư cách Khách. Cần đăng nhập để đặt hàng & nhận bảo vệ Ký Quỹ.'
                      : 'Guest mode. Sign in required before checkout & Escrow protection.'}
                  </span>
                  <button
                    type="button"
                    className="nm-btn-primary-sm"
                    onClick={() => onRequireLogin('Đăng nhập để tiếp tục thanh toán & lưu lịch sử đơn hàng.')}
                  >
                    {lang === 'vi' ? 'Đăng Nhập' : 'Sign In'}
                  </button>
                </div>
              )}

              {groupedByShop.map(([shopId, shopItems]) => {
                const shop = SHOP_BY_ID.get(shopId);
                const availShopVouchers = VOUCHERS.filter(
                  (v) => v.layer === 'shop' && (v.shopId === shopId || v.shopId === null),
                );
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
                        <button type="button" className="nm-del-btn" onClick={() => onRemoveItem(it.key)} title="Remove" aria-label="Remove item">
                          <IconClose size={11} />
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
                        {v.title[lang]} {claimedVouchers.has(v.code) ? '[OK]' : ''}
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
              {/* Saved address quick picker */}
              {currentUser && currentUser.savedAddresses.length > 0 && (
                <div className="nm-saved-addr-row">
                  <span className="nm-muted-xs">{lang === 'vi' ? 'Chọn nhanh sổ địa chỉ:' : 'Saved addresses:'}</span>
                  <div className="nm-variant-pills">
                    {currentUser.savedAddresses.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="nm-btn-outline-sm"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            province: a.province,
                            district: a.district,
                            streetAddress: a.street,
                          }))
                        }
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="nm-two-col">
                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Họ và tên người nhận *' : 'Recipient Full Name *'}</label>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className={`nm-input ${fieldErrors.fullName ? 'nm-input-err' : ''}`}
                    placeholder="Trương Văn Tình"
                  />
                  {fieldErrors.fullName && <span className="nm-field-err">{fieldErrors.fullName}</span>}
                </div>
                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Số điện thoại nhận hàng *' : 'VN Phone Number *'}</label>
                  <input
                    type="tel"
                    value={form.phoneVn}
                    onChange={(e) => setForm({ ...form, phoneVn: e.target.value })}
                    className={`nm-input ${fieldErrors.phoneVn ? 'nm-input-err' : ''}`}
                    placeholder="0931467024"
                  />
                  {fieldErrors.phoneVn && <span className="nm-field-err">{fieldErrors.phoneVn}</span>}
                </div>
              </div>

              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Email nhận hóa đơn & cập nhật vận đơn *' : 'Receipt & Tracking Email *'}</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={`nm-input ${fieldErrors.email ? 'nm-input-err' : ''}`}
                  placeholder="buyer@novamart.vn"
                />
                {fieldErrors.email && <span className="nm-field-err">{fieldErrors.email}</span>}
              </div>

              <div className="nm-two-col">
                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Tỉnh / Thành phố *' : 'Province / City *'}</label>
                  <select
                    value={form.province}
                    onChange={(e) => {
                      const nextProv = e.target.value;
                      setForm({
                        ...form,
                        province: nextProv,
                        district: VN_PROVINCES[nextProv]?.[0] ?? 'Quận 1',
                      });
                    }}
                    className="nm-input"
                  >
                    {Object.keys(VN_PROVINCES).map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Quận / Huyện *' : 'District *'}</label>
                  <select
                    value={form.district}
                    onChange={(e) => setForm({ ...form, district: e.target.value })}
                    className="nm-input"
                  >
                    {districts.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Số nhà, Tên đường, Phường/Xã *' : 'Street Address *'}</label>
                <input
                  type="text"
                  value={form.streetAddress}
                  onChange={(e) => setForm({ ...form, streetAddress: e.target.value })}
                  className={`nm-input ${fieldErrors.streetAddress ? 'nm-input-err' : ''}`}
                  placeholder="128 Nguyễn Huệ, Phường Bến Nghé"
                />
                {fieldErrors.streetAddress && <span className="nm-field-err">{fieldErrors.streetAddress}</span>}
              </div>

              {/* Shipping speed */}
              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Đơn vị & tốc độ vận chuyển' : 'Shipping Speed'}</label>
                <div className="nm-pay-tabs">
                  {(
                    [
                      { id: 'express-2h', vi: 'Hỏa Tốc 2H (+25K)', en: '2H Express (+25K)' },
                      { id: 'standard', vi: 'Nhanh Chuẩn (0đ)', en: 'Standard (+0)' },
                      { id: 'economy', vi: 'Tiết Kiệm (-8K)', en: 'Economy (-8K)' },
                    ] as const
                  ).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      className={`nm-pay-btn ${form.shippingSpeed === sp.id ? 'active' : ''}`}
                      onClick={() => setForm({ ...form, shippingSpeed: sp.id as ShippingSpeed })}
                    >
                      {sp[lang]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional VAT Invoice */}
              <div className="nm-vat-box">
                <label className="nm-check-chip">
                  <input
                    type="checkbox"
                    checked={form.requireVatInvoice}
                    onChange={(e) => setForm({ ...form, requireVatInvoice: e.target.checked })}
                  />
                  <span>{lang === 'vi' ? 'Xuất Hóa Đơn Điện Tử VAT Doanh Nghiệp' : 'Request Corporate VAT Invoice'}</span>
                </label>
                {form.requireVatInvoice && (
                  <div className="nm-two-col" style={{ marginTop: 8 }}>
                    <div className="nm-field-group">
                      <label>{lang === 'vi' ? 'Tên công ty *' : 'Company Name *'}</label>
                      <input
                        type="text"
                        value={form.companyName}
                        onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                        className={`nm-input ${fieldErrors.companyName ? 'nm-input-err' : ''}`}
                        placeholder="Công Ty TNHH TVT Studio"
                      />
                      {fieldErrors.companyName && <span className="nm-field-err">{fieldErrors.companyName}</span>}
                    </div>
                    <div className="nm-field-group">
                      <label>{lang === 'vi' ? 'Mã số thuế (10 số) *' : 'VN Tax Code *'}</label>
                      <input
                        type="text"
                        value={form.taxCode}
                        onChange={(e) => setForm({ ...form, taxCode: e.target.value })}
                        className={`nm-input ${fieldErrors.taxCode ? 'nm-input-err' : ''}`}
                        placeholder="0316889921"
                      />
                      {fieldErrors.taxCode && <span className="nm-field-err">{fieldErrors.taxCode}</span>}
                    </div>
                  </div>
                )}
              </div>

              {/* Payment method selector */}
              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Phương thức thanh toán (Bảo vệ Escrow 100%)' : 'Payment Method (Escrow Protected)'}</label>
                <div className="nm-pay-tabs nm-pay-4">
                  {(
                    [
                      { id: 'VIETQR', label: 'VietQR 24/7' },
                      { id: 'NOVAPAY', label: 'Ví NovaPay' },
                      { id: 'CARD', label: 'Visa / MC' },
                      { id: 'COD', label: 'COD' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`nm-pay-btn ${form.paymentMethod === m.id ? 'active' : ''}`}
                      onClick={() => setForm({ ...form, paymentMethod: m.id })}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {fieldErrors.paymentMethod && <span className="nm-field-err">{fieldErrors.paymentMethod}</span>}
              </div>

              {form.paymentMethod === 'NOVAPAY' && currentUser && (
                <div className="nm-wallet-box">
                  <div>
                    <div className="nm-tag-emerald">VÍ NOVAPAY KÝ QUỸ ESCROW</div>
                    <div>
                      {lang === 'vi' ? 'Số dư khả dụng:' : 'Available balance:'}{' '}
                      <strong>{formatMoney(currentUser.novaPayBalanceVnd, currency)}</strong>
                    </div>
                  </div>
                  <div className="nm-muted-xs">
                    {lang === 'vi'
                      ? 'Tiền giữ tại Ký Quỹ Sàn, chỉ giải ngân khi bạn xác nhận hài lòng.'
                      : 'Funds held in Escrow until you confirm delivery.'}
                  </div>
                </div>
              )}

              {form.paymentMethod === 'CARD' && (
                <div className="nm-card-box">
                  <div className="nm-card-box-head">
                    <strong>{lang === 'vi' ? 'Thông Tin Thẻ Quốc Tế (Kiểm Định Luhn)' : 'Credit/Debit Card (Luhn Verified)'}</strong>
                    <button
                      type="button"
                      className="nm-link-btn"
                      onClick={() =>
                        setForm({
                          ...form,
                          cardNumber: '4532 0151 1283 0366',
                          cardExpiry: '08/29',
                          cardCvv: '842',
                          cardHolder: (currentUser?.fullName || 'TRUONG VAN TINH').toUpperCase(),
                        })
                      }
                    >
                      {lang === 'vi' ? 'Điền thẻ test chuẩn Luhn' : 'Fill Luhn test card'}
                    </button>
                  </div>
                  <div className="nm-field-group">
                    <label>{lang === 'vi' ? 'Số thẻ (16 số) *' : 'Card Number *'}</label>
                    <input
                      type="text"
                      value={form.cardNumber}
                      onChange={(e) => setForm({ ...form, cardNumber: e.target.value })}
                      className={`nm-input ${fieldErrors.cardNumber ? 'nm-input-err' : ''}`}
                      placeholder="4532 0151 1283 0366"
                    />
                    {fieldErrors.cardNumber && <span className="nm-field-err">{fieldErrors.cardNumber}</span>}
                  </div>
                  <div className="nm-two-col">
                    <div className="nm-field-group">
                      <label>MM/YY *</label>
                      <input
                        type="text"
                        value={form.cardExpiry}
                        onChange={(e) => setForm({ ...form, cardExpiry: e.target.value })}
                        className={`nm-input ${fieldErrors.cardExpiry ? 'nm-input-err' : ''}`}
                        placeholder="08/29"
                      />
                      {fieldErrors.cardExpiry && <span className="nm-field-err">{fieldErrors.cardExpiry}</span>}
                    </div>
                    <div className="nm-field-group">
                      <label>CVV *</label>
                      <input
                        type="password"
                        maxLength={4}
                        value={form.cardCvv}
                        onChange={(e) => setForm({ ...form, cardCvv: e.target.value })}
                        className={`nm-input ${fieldErrors.cardCvv ? 'nm-input-err' : ''}`}
                        placeholder="842"
                      />
                      {fieldErrors.cardCvv && <span className="nm-field-err">{fieldErrors.cardCvv}</span>}
                    </div>
                  </div>
                </div>
              )}

              {form.paymentMethod === 'VIETQR' && (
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
                  ? `Đơn hàng sẽ tự động tách thành ${quote.shops.length} đơn con theo từng Shop. Toàn bộ tiền được giữ an toàn tại Ký Quỹ Escrow Sàn và khóa chống trùng đơn Idempotency-Key.`
                  : `Order splits into ${quote.shops.length} per-shop sub-orders protected by Platform Escrow & Idempotency-Key 409 guard.`}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Deterministic Line-by-Line Breakdown & Anti-Double-Spend Token Footer */}
        <div className="nm-drawer-foot">
          <div className="nm-idem-strip" data-testid="checkout-idempotency-strip">
            <span className="nm-tag-emerald">409 ANTI-DOUBLE-SPEND</span>
            <code>{checkoutIdempotencyToken}</code>
          </div>
          {idempotencyGuardNotice && <div className="nm-error-banner" style={{ marginBottom: 8 }}>{idempotencyGuardNotice}</div>}

          <div className="nm-breakdown-list" data-testid="checkout-discount-breakdown">
            {discountLines.map((line) => (
              <div
                key={line.id}
                className={`nm-breakdown-row kind-${line.kind}`}
              >
                <div className="nm-breakdown-left">
                  <span>{line.label}</span>
                  <small>{line.detail}</small>
                </div>
                <strong className={line.kind === 'discount' && line.amountVnd < 0 ? 'nm-save-line' : line.kind === 'total' ? 'nm-grand-val' : ''}>
                  {line.amountVnd < 0
                    ? `-${formatMoney(Math.abs(line.amountVnd), currency)}`
                    : formatMoney(line.amountVnd, currency)}
                </strong>
              </div>
            ))}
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
                onClick={handleProceedToCheckout}
              >
                {currentUser
                  ? lang === 'vi'
                    ? `Nhập Thông Tin & Thanh Toán (${selectedItems.length} SP)`
                    : `Checkout Details (${selectedItems.length} items)`
                  : lang === 'vi'
                    ? 'Đăng Nhập Để Thanh Toán'
                    : 'Sign In to Checkout'}
              </button>
            ) : (
              <button
                type="button"
                className="nm-btn-primary nm-btn-grow"
                disabled={selectedItems.length === 0}
                onClick={handleSubmitOrder}
              >
                {lang === 'vi' ? 'Xác Nhận Đặt Hàng & Ký Quỹ An Toàn' : 'Place Escrow-Protected Order'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const STAGE_LABELS: readonly { vi: string; en: string }[] = [
  { vi: 'Chờ Shop xác nhận', en: 'Confirmed' },
  { vi: 'Đang đóng gói', en: 'Packing' },
  { vi: 'Kho phân loại', en: 'Sorting Hub' },
  { vi: 'Đang giao hàng', en: 'Delivering' },
  { vi: 'Đã giao hàng', en: 'Delivered' },
];

export function OrdersModal({
  open,
  lang,
  currency,
  orders,
  onClose,
  onAdvanceSubOrder,
  onConfirmReceivedReleaseEscrow,
  onOpenDisputeForSubOrder,
}: {
  readonly open: boolean;
  readonly lang: Lang;
  readonly currency: Currency;
  readonly orders: readonly OrderGroup[];
  readonly onClose: () => void;
  readonly onAdvanceSubOrder: (orderGroupId: string, subOrderId: string) => void;
  readonly onConfirmReceivedReleaseEscrow: (orderGroupId: string, subOrderId: string) => void;
  readonly onOpenDisputeForSubOrder: (subOrderId: string) => void;
}) {
  if (!open) return null;
  return (
    <div className="nm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Order Tracker">
      <div className="nm-drawer">
        <div className="nm-drawer-head">
          <div>
            <h3>{lang === 'vi' ? `Đơn Hàng & Bảo Vệ Ký Quỹ (${orders.length})` : `Orders & Escrow Protection (${orders.length})`}</h3>
            <p className="nm-muted-xs">
              {lang === 'vi'
                ? 'Xác nhận hài lòng để giải ngân Shop hoặc mở Tranh Chấp hoàn tiền bất kỳ lúc nào'
                : 'Release Escrow upon satisfaction or open a Return/Refund Dispute'}
            </p>
          </div>
          <button type="button" className="nm-icon-close" onClick={onClose} aria-label="Close"><IconClose /></button>
        </div>
        <div className="nm-drawer-body">
          {orders.length === 0 ? (
            <div className="nm-empty-state">
              <p>{lang === 'vi' ? 'Chưa có đơn hàng nào.' : 'No orders yet.'}</p>
            </div>
          ) : (
            orders.map((ord) => (
              <div key={ord.orderGroupId} className="nm-order-card">
                <div className="nm-order-head">
                  <div>
                    <strong>#{ord.orderGroupId}</strong> · <span>{ord.paymentMethod}</span>
                    <div className="nm-muted-xs">{ord.customerName} · {ord.phoneVn}</div>
                    <div className="nm-muted-xs">{ord.address}</div>
                    {ord.vatInfo && <div className="nm-tag-emerald" style={{ marginTop: 3 }}>VAT: {ord.vatInfo}</div>}
                  </div>
                  <div className="nm-order-total">
                    <strong>{formatMoney(ord.grandTotalVnd, currency)}</strong>
                    <div className="nm-save-xs">-{formatMoney(ord.totalSavingsVnd, currency)}</div>
                  </div>
                </div>
                {ord.subOrders.map((sub) => (
                  <div key={sub.subOrderId} className="nm-suborder-box">
                    <div className="nm-suborder-top">
                      <div>
                        <strong>{sub.shopName}</strong> · <code>{sub.trackingCode}</code>
                      </div>
                      <span
                        className={
                          sub.escrowStatus === 'DISPUTE_OPENED' || sub.escrowStatus === 'ESCALATED_ARBITER'
                            ? 'nm-flash-tag'
                            : 'nm-tag-emerald'
                        }
                      >
                        {sub.escrowStatus === 'HELD_IN_ESCROW'
                          ? 'Ký Quỹ Escrow'
                          : sub.escrowStatus === 'RELEASED_TO_SELLER'
                            ? <><IconCheck size={10} /> Đã Giải Ngân</>
                            : sub.escrowStatus === 'REFUNDED_FULL'
                              ? <><IconCheck size={10} /> Đã Hoàn 100%</>
                              : sub.escrowStatus === 'REFUNDED_PARTIAL'
                                ? <><IconCheck size={10} /> Hoàn 1 Phần</>
                                : 'Đang Tranh Chấp'}
                      </span>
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
                      <span>
                        {sub.items.map((x) => `${x.name[lang]} ×${x.quantity}`).join(', ')} ·{' '}
                        <strong>{formatMoney(sub.payableVnd, currency)}</strong>
                      </span>
                      <div className="nm-ops-cell">
                        {sub.stage < 4 && (
                          <button
                            type="button"
                            className="nm-btn-outline-sm"
                            onClick={() => onAdvanceSubOrder(ord.orderGroupId, sub.subOrderId)}
                          >
                            {lang === 'vi' ? 'Tiến giao hàng →' : 'Advance →'}
                          </button>
                        )}
                        {sub.escrowStatus === 'HELD_IN_ESCROW' && (
                          <>
                            <button
                              type="button"
                              className="nm-btn-primary-sm"
                              onClick={() => onConfirmReceivedReleaseEscrow(ord.orderGroupId, sub.subOrderId)}
                            >
                              {lang === 'vi' ? 'Đã Nhận · Giải Ngân' : 'Confirm Received'}
                            </button>
                            <button
                              type="button"
                              className="nm-btn-outline-sm"
                              onClick={() => {
                                onOpenDisputeForSubOrder(sub.subOrderId);
                                onClose();
                              }}
                            >
                              {lang === 'vi' ? 'Khiếu Nại / Hoàn Tiền' : 'Open Dispute'}
                            </button>
                          </>
                        )}
                      </div>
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
