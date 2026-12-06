import { useState } from 'react';
import { SHOPS } from '../engine/catalogData';
import { formatMoney, getDiscountPercent } from '../engine/marketplaceEngine';
import type {
  Currency,
  Lang,
  MarketplaceProduct,
  ProductColorway,
  ProductReview,
} from '../engine/types';
import { ProductArtwork } from './ProductArtwork';
import { IconCheck, IconClose, IconStar } from './StudioIcons';

interface ProductDetailModalProps {
  readonly product: MarketplaceProduct | null;
  readonly lang: Lang;
  readonly currency: Currency;
  readonly reviews: readonly ProductReview[];
  readonly followedShops: ReadonlySet<string>;
  readonly onClose: () => void;
  readonly onToggleFollowShop: (shopId: string) => void;
  readonly onAddToCart: (product: MarketplaceProduct, cw: ProductColorway, size: string | undefined, qty: number, openCart: boolean) => void;
  readonly onInspect3D: (product: MarketplaceProduct, cw: ProductColorway) => void;
  readonly onSubmitReview: (productId: string, review: ProductReview) => void;
}

export function ProductDetailModal({
  product,
  lang,
  currency,
  reviews,
  followedShops,
  onClose,
  onToggleFollowShop,
  onAddToCart,
  onInspect3D,
  onSubmitReview,
}: ProductDetailModalProps) {
  const [cwIdx, setCwIdx] = useState(0);
  const [sizeIdx, setSizeIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [draftAuthor, setDraftAuthor] = useState('tinh.truong');
  const [draftRating, setDraftRating] = useState(5);
  const [draftComment, setDraftComment] = useState('');

  if (!product) return null;

  const shop = SHOPS.find((s) => s.id === product.shopId);
  const cw = product.colorways[Math.min(cwIdx, product.colorways.length - 1)] ?? product.colorways[0];
  const size = product.sizes?.[Math.min(sizeIdx, product.sizes.length - 1)];
  const disc = getDiscountPercent(product.priceVnd, product.originalPriceVnd);
  const isFollowed = shop ? followedShops.has(shop.id) : false;

  const handleReviewPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftComment.trim()) return;
    onSubmitReview(product.id, {
      id: `rev-${Date.now()}`,
      author: draftAuthor.trim() || 'buyer.novamart',
      rating: draftRating,
      variant: size ? `${cw.name[lang]} · Size ${size}` : cw.name[lang],
      comment: { vi: draftComment.trim(), en: draftComment.trim() },
      verified: true,
      date: '06/12/2026',
      helpfulCount: 1,
    });
    setDraftComment('');
  };

  return (
    <div className="nm-modal-backdrop" role="dialog" aria-modal="true" aria-label={product.name[lang]}>
      <div className="nm-detail-modal">
        <div className="nm-drawer-head">
          <div className="nm-detail-head-tags">
            {shop?.isMall && <span className="nm-mall-tag">MALL</span>}
            {product.isFlashSale && <span className="nm-flash-tag">FLASH SALE -{disc}%</span>}
            {product.freeshipXtra && <span className="nm-tag-emerald">FREESHIP XTRA</span>}
          </div>
          <button type="button" className="nm-icon-close" onClick={onClose} aria-label="Close"><IconClose /></button>
        </div>

        <div className="nm-detail-grid">
          <div className="nm-detail-left">
            <ProductArtwork product={product} className="nm-detail-art" />
            <button
              type="button"
              className="nm-btn-3d-launch"
              onClick={() => {
                onInspect3D(product, cw);
                onClose();
              }}
            >
              {lang === 'vi' ? 'Mở Phòng Xoay 3D 360° & Tách Lớp' : 'Open 360° 3D Studio & Cutaway'}
            </button>
            <ul className="nm-spec-list">
              {product.specs.map((s) => (
                <li key={s.en}><IconCheck size={12} /> {s[lang]}</li>
              ))}
            </ul>
          </div>

          <div className="nm-detail-right">
            <h2>{product.name[lang]}</h2>
            <div className="nm-rating-bar">
              <span className="nm-stars"><IconStar size={12} /> {product.rating.toFixed(1)}</span>
              <span>· {product.reviewCount.toLocaleString('vi-VN')} {lang === 'vi' ? 'Đánh giá' : 'Reviews'}</span>
              <span>· {lang === 'vi' ? 'Đã bán' : 'Sold'} {product.soldCount.toLocaleString('vi-VN')}</span>
            </div>

            <div className="nm-detail-price-box">
              <span className="nm-detail-price">{formatMoney(product.priceVnd, currency)}</span>
              <span className="nm-price-old">{formatMoney(product.originalPriceVnd, currency)}</span>
              {disc > 0 && <span className="nm-flash-tag">-{disc}%</span>}
            </div>

            <p className="nm-detail-desc">{product.description[lang]}</p>

            {/* Colorway selector */}
            <div className="nm-variant-block">
              <label>{lang === 'vi' ? 'Phân loại màu:' : 'Colorway:'} <strong>{cw.name[lang]}</strong></label>
              <div className="nm-variant-pills">
                {product.colorways.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`nm-var-pill ${idx === cwIdx ? 'active' : ''}`}
                    onClick={() => setCwIdx(idx)}
                  >
                    <span className="nm-dot-mini" style={{ background: c.primaryHex }} />
                    {c.name[lang]}
                  </button>
                ))}
              </div>
            </div>

            {product.sizes && (
              <div className="nm-variant-block">
                <label>{lang === 'vi' ? 'Kích cỡ:' : 'Size:'} <strong>{size}</strong></label>
                <div className="nm-variant-pills">
                  {product.sizes.map((sz, idx) => (
                    <button
                      key={sz}
                      type="button"
                      className={`nm-var-pill ${idx === sizeIdx ? 'active' : ''}`}
                      onClick={() => setSizeIdx(idx)}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="nm-buy-bar">
              <div className="nm-qty-ctrl">
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))}>-</button>
                <span>{qty}</span>
                <button type="button" onClick={() => setQty((q) => Math.min(product.stock, q + 1))}>+</button>
              </div>
              <span className="nm-muted-xs">
                {lang === 'vi' ? `Còn ${product.stock} sản phẩm` : `${product.stock} in stock`}
              </span>
            </div>

            <div className="nm-detail-actions">
              <button
                type="button"
                className="nm-btn-secondary"
                onClick={() => onAddToCart(product, cw, size, qty, false)}
              >
                {lang === 'vi' ? '+ Thêm Vào Giỏ Hàng' : '+ Add to Cart'}
              </button>
              <button
                type="button"
                className="nm-btn-primary"
                onClick={() => {
                  onAddToCart(product, cw, size, qty, true);
                  onClose();
                }}
              >
                {lang === 'vi' ? 'Mua Ngay · Áp Mã Sàn' : 'Buy Now · Stack Vouchers'}
              </button>
            </div>

            {/* Shop card */}
            {shop && (
              <div className="nm-shop-strip">
                <div>
                  <div className="nm-shop-strip-name">
                    <span className="nm-mall-tag">{shop.badgeText[lang]}</span>
                    <strong>{shop.name}</strong>
                  </div>
                  <div className="nm-muted-xs">
                    {shop.city} · <IconStar size={11} /> {shop.rating} · {lang === 'vi' ? 'Phản hồi' : 'Chat'} {shop.responseRate}% ·{' '}
                    {(shop.followers / 1000).toFixed(1)}K {lang === 'vi' ? 'theo dõi' : 'followers'}
                  </div>
                </div>
                <button
                  type="button"
                  className={`nm-btn-outline-sm ${isFollowed ? 'active' : ''}`}
                  onClick={() => onToggleFollowShop(shop.id)}
                >
                  {isFollowed
                    ? <><IconCheck size={11} /> {lang === 'vi' ? 'Đang Theo Dõi' : 'Following'}</>
                    : lang === 'vi' ? '+ Theo Dõi Shop' : '+ Follow'}
                </button>
              </div>
            )}

            {/* Reviews */}
            <div className="nm-reviews-section">
              <h4>{lang === 'vi' ? `Đánh Giá Đã Mua Hàng (${reviews.length})` : `Verified Reviews (${reviews.length})`}</h4>
              <div className="nm-reviews-list">
                {reviews.map((r) => (
                  <div key={r.id} className="nm-review-card">
                    <div className="nm-review-top">
                      <strong>{r.author}</strong>
                      <span className="nm-stars">
                        {Array.from({ length: r.rating }).map((_, idx) => (
                          <IconStar key={idx} size={11} />
                        ))}
                      </span>
                      <span className="nm-muted-xs">{r.variant} · {r.date}</span>
                    </div>
                    <p>{r.comment[lang]}</p>
                  </div>
                ))}
              </div>
              <form className="nm-review-form" onSubmit={handleReviewPost}>
                <input
                  type="text"
                  value={draftAuthor}
                  onChange={(e) => setDraftAuthor(e.target.value)}
                  className="nm-input-sm"
                  placeholder="Tên hiển thị"
                />
                <select
                  value={draftRating}
                  onChange={(e) => setDraftRating(Number(e.target.value))}
                  className="nm-select-sm"
                >
                  <option value={5}>5 / 5</option>
                  <option value={4}>4 / 5</option>
                  <option value={3}>3 / 5</option>
                </select>
                <input
                  type="text"
                  value={draftComment}
                  onChange={(e) => setDraftComment(e.target.value)}
                  className="nm-input-sm nm-grow"
                  placeholder={lang === 'vi' ? 'Viết cảm nhận thực tế về sản phẩm...' : 'Write a verified buyer review...'}
                />
                <button type="submit" className="nm-btn-primary-sm">
                  {lang === 'vi' ? 'Gửi' : 'Post'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
