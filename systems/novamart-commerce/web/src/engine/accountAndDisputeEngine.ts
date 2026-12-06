import type {
  AccountRole,
  CheckoutPersonalForm,
  DisputeCase,
  DisputeReason,
  EscrowStatus,
  OrderGroup,
  ShippingSpeed,
  UserAccount,
} from './types';

export function hashPasswordDeterministic(password: string, salt: string): string {
  const input = `${salt}::novamart-v4::${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 2246822519);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`.toUpperCase();
}

export const DEMO_ACCOUNTS: readonly UserAccount[] = [
  {
    id: 'usr-buyer-vip',
    fullName: 'Trương Văn Tình',
    email: 'buyer@novamart.vn',
    phoneVn: '0931467024',
    role: 'buyer',
    ownedShopId: 'shop-audio',
    tierLabel: { vi: 'Thành Viên Kim Cương', en: 'Diamond Buyer' },
    novaPayBalanceVnd: 12_500_000,
    novaXu: 65_000,
    savedAddresses: [
      {
        id: 'addr-hcm',
        label: 'Nhà Riêng · Quận 1',
        province: 'TP. Hồ Chí Minh',
        district: 'Quận 1',
        street: '128 Nguyễn Huệ, P. Bến Nghé',
      },
      {
        id: 'addr-td',
        label: 'Văn Phòng · TP. Thủ Đức',
        province: 'TP. Hồ Chí Minh',
        district: 'TP. Thủ Đức',
        street: 'Khu Công Nghệ Cao, Đường D1',
      },
    ],
    passwordHash: hashPasswordDeterministic('NovaMart@2026', 'buyer@novamart.vn'),
  },
  {
    id: 'usr-seller-mall',
    fullName: 'Nguyễn Minh Khoa',
    email: 'seller@novaaudio.vn',
    phoneVn: '0908112233',
    role: 'seller',
    ownedShopId: 'shop-audio',
    tierLabel: { vi: 'Chủ Gian Hàng Mall', en: 'Official Mall Seller' },
    novaPayBalanceVnd: 48_200_000,
    novaXu: 12_000,
    savedAddresses: [
      {
        id: 'addr-shop',
        label: 'Kho Tổng NovaAudio · Tân Bình',
        province: 'TP. Hồ Chí Minh',
        district: 'Quận Tân Bình',
        street: '364 Cộng Hòa, P.13',
      },
    ],
    passwordHash: hashPasswordDeterministic('Seller@2026', 'seller@novaaudio.vn'),
  },
  {
    id: 'usr-arbiter-core',
    fullName: 'Trần Thảo Vy',
    email: 'arbiter@novamart.vn',
    phoneVn: '0912889900',
    role: 'arbiter',
    ownedShopId: null,
    tierLabel: { vi: 'Trọng Tài Escrow Sàn', en: 'Escrow Dispute Arbiter' },
    novaPayBalanceVnd: 5_000_000,
    novaXu: 10_000,
    savedAddresses: [
      {
        id: 'addr-hq',
        label: 'Trụ Sở NovaMart HQ',
        province: 'TP. Hồ Chí Minh',
        district: 'Quận 3',
        street: '72 Nguyễn Thị Minh Khai',
      },
    ],
    passwordHash: hashPasswordDeterministic('Arbiter@2026', 'arbiter@novamart.vn'),
  },
];

export const VN_PROVINCES: Readonly<Record<string, readonly string[]>> = {
  'TP. Hồ Chí Minh': ['Quận 1', 'Quận 3', 'Quận 7', 'Quận Bình Thạnh', 'Quận Tân Bình', 'TP. Thủ Đức'],
  'Hà Nội': ['Quận Hoàn Kiếm', 'Quận Cầu Giấy', 'Quận Đống Đa', 'Quận Thanh Xuân', 'Quận Nam Từ Liêm'],
  'Đà Nẵng': ['Quận Hải Châu', 'Quận Sơn Trà', 'Quận Thanh Khê', 'Quận Ngũ Hành Sơn'],
  'Cần Thơ': ['Quận Ninh Kiều', 'Quận Cái Răng', 'Quận Bình Thủy'],
};

export const SHIPPING_SURCHARGE_VND: Record<ShippingSpeed, number> = {
  'express-2h': 25_000,
  standard: 0,
  economy: -8_000,
};

export function verifyLuhnCard(rawCard: string): boolean {
  const digits = rawCard.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

const VN_PHONE_RE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const VN_TAX_RE = /^\d{10}(-\d{3})?$/;
const CARD_EXP_RE = /^(0[1-9]|1[0-2])\/\d{2}$/;

export interface CheckoutValidationResult {
  readonly valid: boolean;
  readonly fieldErrors: Readonly<Record<string, string>>;
}

export function validateCheckoutPersonalInfo(
  form: CheckoutPersonalForm,
  grandTotalVnd: number,
  novaPayBalanceVnd: number,
  lang: 'vi' | 'en' = 'vi',
): CheckoutValidationResult {
  const errs: Record<string, string> = {};

  if (form.fullName.trim().length < 3) {
    errs.fullName = lang === 'vi' ? 'Vui lòng nhập họ tên đầy đủ (≥ 3 ký tự).' : 'Full name must be at least 3 characters.';
  }
  if (!VN_PHONE_RE.test(form.phoneVn.trim())) {
    errs.phoneVn = lang === 'vi' ? 'SĐT Việt Nam không hợp lệ (VD: 0931467024).' : 'Invalid VN phone number (e.g. 0931467024).';
  }
  if (!EMAIL_RE.test(form.email.trim())) {
    errs.email = lang === 'vi' ? 'Email nhận hóa đơn không hợp lệ.' : 'Invalid receipt email format.';
  }
  if (!form.province.trim() || !form.district.trim() || form.streetAddress.trim().length < 5) {
    errs.streetAddress = lang === 'vi' ? 'Vui lòng nhập địa chỉ chi tiết (số nhà, tên đường ≥ 5 ký tự).' : 'Enter complete street address (≥ 5 chars).';
  }

  if (form.requireVatInvoice) {
    if (form.companyName.trim().length < 3) {
      errs.companyName = lang === 'vi' ? 'Nhập tên doanh nghiệp xuất hóa đơn VAT.' : 'Company name required for VAT invoice.';
    }
    if (!VN_TAX_RE.test(form.taxCode.trim())) {
      errs.taxCode = lang === 'vi' ? 'Mã số thuế gồm 10 chữ số (hoặc 10-3 số).' : 'VN Tax Code must be 10 digits.';
    }
  }

  if (form.paymentMethod === 'NOVAPAY' && novaPayBalanceVnd < grandTotalVnd) {
    errs.paymentMethod =
      lang === 'vi'
        ? `Số dư Ví NovaPay không đủ (Còn ${novaPayBalanceVnd.toLocaleString('vi-VN')}₫).`
        : 'Insufficient NovaPay wallet balance.';
  }

  if (form.paymentMethod === 'CARD') {
    if (!verifyLuhnCard(form.cardNumber)) {
      errs.cardNumber = lang === 'vi' ? 'Số thẻ Visa/Mastercard không qua kiểm định Luhn.' : 'Invalid card number (Luhn check failed).';
    }
    if (!CARD_EXP_RE.test(form.cardExpiry.trim())) {
      errs.cardExpiry = lang === 'vi' ? 'Ngày hết hạn dạng MM/YY (VD: 08/29).' : 'Use MM/YY expiry format.';
    }
    if (!/^\d{3,4}$/.test(form.cardCvv.trim())) {
      errs.cardCvv = lang === 'vi' ? 'CVV gồm 3–4 chữ số.' : 'CVV must be 3–4 digits.';
    }
    if (form.cardHolder.trim().length < 3) {
      errs.cardHolder = lang === 'vi' ? 'Nhập tên chủ thẻ in hoa.' : 'Cardholder name required.';
    }
  }

  return { valid: Object.keys(errs).length === 0, fieldErrors: errs };
}

export function validateRegistration(params: {
  fullName: string;
  email: string;
  phoneVn: string;
  password: string;
  existingEmails: ReadonlySet<string>;
  role: AccountRole;
}): { valid: boolean; error?: string; account?: UserAccount } {
  if (params.fullName.trim().length < 3) return { valid: false, error: 'Họ tên tối thiểu 3 ký tự.' };
  if (!EMAIL_RE.test(params.email.trim())) return { valid: false, error: 'Email không đúng định dạng.' };
  if (params.existingEmails.has(params.email.trim().toLowerCase())) {
    return { valid: false, error: 'Email này đã được đăng ký tài khoản.' };
  }
  if (!VN_PHONE_RE.test(params.phoneVn.trim())) return { valid: false, error: 'SĐT Việt Nam không hợp lệ (03/05/07/08/09 + 8 số).' };
  if (params.password.length < 6) return { valid: false, error: 'Mật khẩu tối thiểu 6 ký tự.' };

  const emailNorm = params.email.trim().toLowerCase();
  const account: UserAccount = {
    id: `usr-${Date.now()}`,
    fullName: params.fullName.trim(),
    email: emailNorm,
    phoneVn: params.phoneVn.trim(),
    role: params.role,
    ownedShopId: params.role === 'seller' ? 'shop-audio' : null,
    tierLabel:
      params.role === 'seller'
        ? { vi: 'Đối Tác Người Bán Mới', en: 'Verified Seller Partner' }
        : { vi: 'Thành Viên NovaMart', en: 'NovaMart Member' },
    novaPayBalanceVnd: 6_000_000,
    novaXu: 50_000,
    savedAddresses: [
      {
        id: 'addr-default',
        label: 'Địa chỉ mặc định',
        province: 'TP. Hồ Chí Minh',
        district: 'Quận 1',
        street: '100 Lê Lợi, P. Bến Thành',
      },
    ],
    passwordHash: hashPasswordDeterministic(params.password, emailNorm),
  };
  return { valid: true, account };
}

/* =========================================================================
   ESCROW & DISPUTE RESOLUTION ENGINE (Parity with .NET 10 DisputeResolutionEngine)
   ========================================================================= */

export function openDisputeCase(params: {
  seq: number;
  orderGroupId: string;
  subOrderId: string;
  shopId: string;
  shopName: string;
  buyerName: string;
  buyerEmail: string;
  productSummary: string;
  escrowAmountVnd: number;
  reason: DisputeReason;
  buyerClaimText: string;
  hasUnboxVideo: boolean;
  hasCarrierWeightMismatch: boolean;
  evidenceCode: string;
  requestedRefundVnd: number;
}): DisputeCase {
  const safeEscrow = Math.max(0, Math.round(params.escrowAmountVnd));
  const safeReq = Math.max(0, Math.min(safeEscrow, Math.round(params.requestedRefundVnd)));
  const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · 06/12';

  return {
    disputeId: `DSP-2612-${String(params.seq).padStart(4, '0')}`,
    orderGroupId: params.orderGroupId,
    subOrderId: params.subOrderId,
    shopId: params.shopId,
    shopName: params.shopName,
    buyerName: params.buyerName,
    buyerEmail: params.buyerEmail,
    productSummary: params.productSummary,
    escrowAmountVnd: safeEscrow,
    reason: params.reason,
    buyerClaimText: params.buyerClaimText.trim() || 'Sản phẩm không đúng kỳ vọng chất lượng.',
    hasUnboxVideo: params.hasUnboxVideo,
    hasCarrierWeightMismatch: params.hasCarrierWeightMismatch,
    evidenceCode: params.evidenceCode.trim() || `VID-UNBOX-${params.seq}`,
    requestedRefundVnd: safeReq,
    status: 'DISPUTE_OPENED',
    sellerProvidedPackingCctv: false,
    sellerResponseNote: null,
    proposedPartialRefundVnd: null,
    finalBuyerRefundVnd: 0,
    finalSellerPayoutVnd: 0,
    arbiterVerdictNote: null,
    slaHoursLeft: 48,
    auditTrail: [
      {
        timestamp: nowStr,
        actorRole: 'BUYER',
        action: 'OPEN_DISPUTE',
        note: `Đóng băng ký quỹ ${safeEscrow.toLocaleString('vi-VN')}₫ · Yêu cầu hoàn ${safeReq.toLocaleString('vi-VN')}₫ (${params.reason}).`,
      },
    ],
  };
}

export function sellerRespondToDispute(
  item: DisputeCase,
  action: {
    decision: 'ACCEPT_FULL_REFUND' | 'OFFER_PARTIAL' | 'ESCALATE_ARBITER';
    proposedPartialRefundVnd?: number;
    providedPackingCctv: boolean;
    note: string;
  },
): DisputeCase {
  if (
    item.status === 'REFUNDED_FULL' ||
    item.status === 'REFUNDED_PARTIAL' ||
    item.status === 'RELEASED_TO_SELLER'
  ) {
    return item;
  }

  const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · 06/12';

  if (action.decision === 'ACCEPT_FULL_REFUND') {
    return {
      ...item,
      status: 'REFUNDED_FULL',
      sellerResponseNote: action.note || 'Shop đồng ý hoàn 100% tiền ký quỹ cho khách hàng.',
      finalBuyerRefundVnd: item.escrowAmountVnd,
      finalSellerPayoutVnd: 0,
      slaHoursLeft: 0,
      auditTrail: [
        ...item.auditTrail,
        {
          timestamp: nowStr,
          actorRole: 'SELLER',
          action: 'ACCEPT_FULL_REFUND',
          note: action.note || 'Chấp nhận hoàn 100% vào Ví NovaPay người mua.',
        },
      ],
    };
  }

  if (action.decision === 'OFFER_PARTIAL') {
    const offer = Math.max(
      0,
      Math.min(item.escrowAmountVnd, Math.round(action.proposedPartialRefundVnd ?? Math.floor(item.escrowAmountVnd * 0.4))),
    );
    return {
      ...item,
      status: 'SELLER_RESPONDED',
      sellerProvidedPackingCctv: action.providedPackingCctv,
      sellerResponseNote: action.note || 'Shop đề xuất hỗ trợ hoàn tiền một phần giữ hàng.',
      proposedPartialRefundVnd: offer,
      auditTrail: [
        ...item.auditTrail,
        {
          timestamp: nowStr,
          actorRole: 'SELLER',
          action: 'OFFER_PARTIAL',
          note: `Đề xuất hòa giải hoàn ${offer.toLocaleString('vi-VN')}₫: ${action.note}`,
        },
      ],
    };
  }

  return {
    ...item,
    status: 'ESCALATED_ARBITER',
    sellerProvidedPackingCctv: action.providedPackingCctv,
    sellerResponseNote: action.note || 'Shop cung cấp CCTV đóng gói nguyên seal, yêu cầu Trọng Tài Sàn phán quyết.',
    auditTrail: [
      ...item.auditTrail,
      {
        timestamp: nowStr,
        actorRole: 'SELLER',
        action: 'ESCALATE_ARBITER',
        note: `${action.providedPackingCctv ? '[Đính kèm CCTV đóng gói] ' : ''}${action.note}`,
      },
    ],
  };
}

export function buyerAcceptPartialOffer(item: DisputeCase): DisputeCase {
  if (item.status !== 'SELLER_RESPONDED' || item.proposedPartialRefundVnd === null) return item;
  const refund = Math.max(0, Math.min(item.escrowAmountVnd, item.proposedPartialRefundVnd));
  const payout = item.escrowAmountVnd - refund;
  const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · 06/12';

  return {
    ...item,
    status: 'REFUNDED_PARTIAL',
    finalBuyerRefundVnd: refund,
    finalSellerPayoutVnd: payout,
    slaHoursLeft: 0,
    auditTrail: [
      ...item.auditTrail,
      {
        timestamp: nowStr,
        actorRole: 'BUYER',
        action: 'ACCEPT_PARTIAL_SETTLEMENT',
        note: `Người mua đồng ý hòa giải: Hoàn ${refund.toLocaleString('vi-VN')}₫, giải ngân Shop ${payout.toLocaleString('vi-VN')}₫.`,
      },
    ],
  };
}

export function arbitrateDisputeCase(item: DisputeCase): DisputeCase {
  if (
    item.status === 'REFUNDED_FULL' ||
    item.status === 'REFUNDED_PARTIAL' ||
    item.status === 'RELEASED_TO_SELLER'
  ) {
    return item;
  }

  let buyerScore = 20;
  if (item.hasUnboxVideo) buyerScore += 45;
  if (item.hasCarrierWeightMismatch) buyerScore += 35;
  if (item.reason === 'NEVER_DELIVERED') buyerScore += 30;

  let sellerScore = 25;
  if (item.sellerProvidedPackingCctv) sellerScore += 45;
  if (!item.hasUnboxVideo) sellerScore += 20;

  let nextStatus: EscrowStatus;
  let buyerRefund: number;
  let sellerPayout: number;
  let verdict: string;

  if (buyerScore - sellerScore >= 20) {
    nextStatus = 'REFUNDED_FULL';
    buyerRefund = item.escrowAmountVnd;
    sellerPayout = 0;
    verdict = `Phán quyết nghiêng về Người Mua (Điểm bằng chứng ${buyerScore} vs ${sellerScore}): Hoàn 100% ký quỹ về Ví NovaPay.`;
  } else if (sellerScore - buyerScore >= 20) {
    nextStatus = 'RELEASED_TO_SELLER';
    buyerRefund = 0;
    sellerPayout = item.escrowAmountVnd;
    verdict = `Phán quyết nghiêng về Người Bán (CCTV xác thực ${sellerScore} vs ${buyerScore}): Giải ngân 100% ký quỹ cho Shop.`;
  } else {
    nextStatus = 'REFUNDED_PARTIAL';
    buyerRefund = Math.floor(item.escrowAmountVnd / 2);
    sellerPayout = item.escrowAmountVnd - buyerRefund;
    verdict = `Phán quyết chia sẻ rủi ro 50/50 (${buyerScore} vs ${sellerScore}): Hoàn ${buyerRefund.toLocaleString('vi-VN')}₫ & Giải ngân Shop ${sellerPayout.toLocaleString('vi-VN')}₫.`;
  }

  const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · 06/12';

  return {
    ...item,
    status: nextStatus,
    finalBuyerRefundVnd: buyerRefund,
    finalSellerPayoutVnd: sellerPayout,
    arbiterVerdictNote: verdict,
    slaHoursLeft: 0,
    auditTrail: [
      ...item.auditTrail,
      {
        timestamp: nowStr,
        actorRole: 'ARBITER',
        action: nextStatus,
        note: verdict,
      },
    ],
  };
}

export const INITIAL_ORDERS: readonly OrderGroup[] = [
  {
    orderGroupId: 'NM2612050998',
    idempotencyKey: 'idem-seed-0998',
    createdAt: '14:20 · 05/12/2026',
    buyerEmail: 'buyer@novamart.vn',
    customerName: 'Trương Văn Tình',
    phoneVn: '0931467024',
    address: '128 Nguyễn Huệ, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    paymentMethod: 'NOVAPAY',
    grandTotalVnd: 3_360_000,
    totalSavingsVnd: 585_000,
    vietQrPayload: '00020101021238540010A00000072701240006970436011010298765430208QRIBFTTA5303704540733600005802VN62190815NM NM26120509986304B1F2',
    subOrders: [
      {
        subOrderId: 'NM2612050998-S1',
        shopId: 'shop-audio',
        shopName: 'NovaAudio Flagship Mall',
        payableVnd: 1_900_000,
        trackingCode: 'NVXVN099801',
        stage: 4,
        escrowStatus: 'DISPUTE_OPENED',
        items: [
          {
            productId: 'novapods-anc',
            name: { vi: 'NovaPods Studio ANC', en: 'NovaPods Studio ANC' },
            variantLabel: 'Titan Đồng Hồng',
            quantity: 1,
            unitPriceVnd: 2_190_000,
          },
        ],
      },
      {
        subOrderId: 'NM2612050998-S2',
        shopId: 'shop-sport',
        shopName: 'AeroStride Official Store',
        payableVnd: 1_460_000,
        trackingCode: 'NVXVN099802',
        stage: 3,
        escrowStatus: 'HELD_IN_ESCROW',
        items: [
          {
            productId: 'aerostride-carbon',
            name: { vi: 'AeroStride Carbon X', en: 'AeroStride Carbon X' },
            variantLabel: 'Cam San Hô Tốc Độ · Size 42',
            quantity: 1,
            unitPriceVnd: 1_690_000,
          },
        ],
      },
    ],
  },
];

export const INITIAL_DISPUTES: readonly DisputeCase[] = [
  openDisputeCase({
    seq: 101,
    orderGroupId: 'NM2612050998',
    subOrderId: 'NM2612050998-S1',
    shopId: 'shop-audio',
    shopName: 'NovaAudio Flagship Mall',
    buyerName: 'Trương Văn Tình',
    buyerEmail: 'buyer@novamart.vn',
    productSummary: 'NovaPods Studio ANC · Titan Đồng Hồng ×1',
    escrowAmountVnd: 1_900_000,
    reason: 'DAMAGED_ITEM',
    buyerClaimText: 'Hộp vận chuyển bị móp góc trái, kèm video unbox liền mạch cho thấy củ tai trái bị rè khi bật ANC -48dB.',
    hasUnboxVideo: true,
    hasCarrierWeightMismatch: false,
    evidenceCode: 'VID-UNBOX-0998-HD.MP4',
    requestedRefundVnd: 1_900_000,
  }),
];
