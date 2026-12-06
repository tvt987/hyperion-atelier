import type { Lang } from '../engine/types';

export type LiveShowBeatId = 'welcome-pitch' | 'product-closeup' | 'flash-drop' | 'deal-sealed';
export type LiveCamAngle = 'host-wide' | 'product-closeup' | 'studio-angle';

export interface LiveShowBeatSpec {
  readonly id: LiveShowBeatId;
  readonly stepCode: '01' | '02' | '03' | '04';
  readonly label: { readonly vi: string; readonly en: string };
  readonly shortLabel: { readonly vi: string; readonly en: string };
  readonly camAngle: LiveCamAngle;
  readonly mcTurnToPlinth: number;
  readonly pickupBlend: number;
  readonly speechEnergy: number;
  readonly haloHex: string;
  readonly haloSweepSpeed: number;
  readonly haloIntensity: number;
  readonly badgeText: { readonly vi: string; readonly en: string };
}

export const LIVE_SHOW_BEATS: readonly LiveShowBeatSpec[] = [
  {
    id: 'welcome-pitch',
    stepCode: '01',
    label: { vi: '01 Welcome Pitch', en: '01 Welcome Pitch' },
    shortLabel: { vi: '01 Chào Sóng', en: '01 Welcome' },
    camAngle: 'host-wide',
    mcTurnToPlinth: 0.14,
    pickupBlend: 0.0,
    speechEnergy: 1.0,
    haloHex: '#F59E0B',
    haloSweepSpeed: 0.65,
    haloIntensity: 0.72,
    badgeText: { vi: 'CHÀO SÓNG MEGA LIVE', en: 'WELCOME PITCH LIVE' },
  },
  {
    id: 'product-closeup',
    stepCode: '02',
    label: { vi: '02 Product Closeup', en: '02 Product Closeup' },
    shortLabel: { vi: '02 Cận SP', en: '02 Closeup' },
    camAngle: 'product-closeup',
    mcTurnToPlinth: 0.42,
    pickupBlend: 1.0,
    speechEnergy: 1.15,
    haloHex: '#38BDF8',
    haloSweepSpeed: 1.05,
    haloIntensity: 0.95,
    badgeText: { vi: 'MC NÂNG CẬN CẢNH 3D', en: 'MC PRODUCT PICKUP' },
  },
  {
    id: 'flash-drop',
    stepCode: '03',
    label: { vi: '03 Flash Drop 99s', en: '03 Flash Drop 99s' },
    shortLabel: { vi: '03 Drop 99s', en: '03 Flash 99s' },
    camAngle: 'host-wide',
    mcTurnToPlinth: 0.34,
    pickupBlend: 0.88,
    speechEnergy: 1.48,
    haloHex: '#FE2C55',
    haloSweepSpeed: 1.75,
    haloIntensity: 1.2,
    badgeText: { vi: 'ĐẾM NGƯỢC FLASH DROP 99S', en: 'FLASH DROP 99S LIVE' },
  },
  {
    id: 'deal-sealed',
    stepCode: '04',
    label: { vi: '04 Deal Sealed', en: '04 Deal Sealed' },
    shortLabel: { vi: '04 Chốt Deal', en: '04 Sealed' },
    camAngle: 'studio-angle',
    mcTurnToPlinth: 0.18,
    pickupBlend: 0.15,
    speechEnergy: 0.92,
    haloHex: '#10B981',
    haloSweepSpeed: 0.85,
    haloIntensity: 0.88,
    badgeText: { vi: 'CHỐT ĐƠN KÝ QUỸ ESCROW', en: 'DEAL SEALED · ESCROW' },
  },
] as const;

export const AUTO_CYCLE_INTERVAL_SEC = 6.5;
export const SKU_PICKUP_PULSE_SEC = 4.2;

export interface LiveDirectorState {
  readonly activeBeat: LiveShowBeatId;
  readonly autoCycle: boolean;
  readonly beatElapsedSec: number;
  readonly pickupPulseRemainingSec: number;
  readonly lastPinnedProductId: string | null;
}

export function getShowBeatSpec(beatId: LiveShowBeatId): LiveShowBeatSpec {
  return LIVE_SHOW_BEATS.find((b) => b.id === beatId) ?? LIVE_SHOW_BEATS[0];
}

export function getNextShowBeatId(current: LiveShowBeatId): LiveShowBeatId {
  const idx = LIVE_SHOW_BEATS.findIndex((b) => b.id === current);
  const nextIdx = idx < 0 ? 0 : (idx + 1) % LIVE_SHOW_BEATS.length;
  return LIVE_SHOW_BEATS[nextIdx].id;
}

export function createInitialDirectorState(initialProductId: string | null = null): LiveDirectorState {
  return {
    activeBeat: 'welcome-pitch',
    autoCycle: true,
    beatElapsedSec: 0,
    pickupPulseRemainingSec: 0,
    lastPinnedProductId: initialProductId,
  };
}

export function selectShowBeat(state: LiveDirectorState, beatId: LiveShowBeatId): LiveDirectorState {
  return {
    ...state,
    activeBeat: beatId,
    beatElapsedSec: 0,
    pickupPulseRemainingSec: beatId === 'product-closeup' || beatId === 'flash-drop' ? SKU_PICKUP_PULSE_SEC : 0,
  };
}

export function toggleDirectorAutoCycle(state: LiveDirectorState): LiveDirectorState {
  return {
    ...state,
    autoCycle: !state.autoCycle,
    beatElapsedSec: 0,
  };
}

export function triggerSkuPickupChoreography(
  state: LiveDirectorState,
  productId: string,
): LiveDirectorState {
  return {
    ...state,
    activeBeat: 'product-closeup',
    beatElapsedSec: 0,
    pickupPulseRemainingSec: SKU_PICKUP_PULSE_SEC,
    lastPinnedProductId: productId,
  };
}

export function advanceDirectorTick(state: LiveDirectorState, rawDtSec: number): LiveDirectorState {
  const dt = Number.isFinite(rawDtSec) && rawDtSec > 0 ? Math.min(rawDtSec, 0.25) : 0;
  if (dt === 0) return state;

  const nextPulse = Math.max(0, state.pickupPulseRemainingSec - dt);
  if (!state.autoCycle) {
    return nextPulse === state.pickupPulseRemainingSec
      ? state
      : { ...state, pickupPulseRemainingSec: nextPulse };
  }

  const nextElapsed = state.beatElapsedSec + dt;
  if (nextElapsed >= AUTO_CYCLE_INTERVAL_SEC) {
    return {
      ...state,
      activeBeat: getNextShowBeatId(state.activeBeat),
      beatElapsedSec: 0,
      pickupPulseRemainingSec: nextPulse,
    };
  }

  return {
    ...state,
    beatElapsedSec: nextElapsed,
    pickupPulseRemainingSec: nextPulse,
  };
}

export function computeEffectivePickupBlend(state: LiveDirectorState): number {
  const spec = getShowBeatSpec(state.activeBeat);
  if (state.pickupPulseRemainingSec > 0) {
    const pulseWeight = Math.min(1, state.pickupPulseRemainingSec / 1.2);
    return Math.max(spec.pickupBlend, 0.94 * pulseWeight);
  }
  return spec.pickupBlend;
}

export function buildDirectorPitchLine(params: {
  readonly beatId: LiveShowBeatId;
  readonly productShortName: string;
  readonly discountPct: number;
  readonly remainingQuota: number;
  readonly lang: Lang;
}): string {
  const { beatId, productShortName, discountPct, remainingQuota, lang } = params;
  const discTag = discountPct > 0 ? `-${discountPct}%` : 'MALL';
  if (lang === 'en') {
    switch (beatId) {
      case 'welcome-pitch':
        return `Welcome to NovaMart Live v5.0! Spotlight on ${productShortName} (${discTag}) with 3-layer stackable vouchers + Escrow.`;
      case 'product-closeup':
        return `Holding ${productShortName} right up to camera—check the sculpted finish and switch live colorways below!`;
      case 'flash-drop':
        return `FLASH DROP 99S ACTIVE! Only ${remainingQuota} units of ${productShortName} (${discTag}) left—lock your RowVersion slot now!`;
      case 'deal-sealed':
        return `Orders rolling in! Stack Shop -10% + FreeShip -35K + NovaXu with 100% Platform Escrow protection.`;
    }
  }
  switch (beatId) {
    case 'welcome-pitch':
      return `Chào mừng vào sóng NovaMart Live v5.0! Tâm điểm hôm nay là ${productShortName} (${discTag}) xếp tầng 3 lớp voucher + Escrow.`;
    case 'product-closeup':
      return `MC Bảo Trâm nâng cận cảnh ${productShortName} ngay trên tay—anh chị soi chi tiết 3D và đổi phối màu trực tiếp nhé!`;
    case 'flash-drop':
      return `FLASH DROP 99S ĐANG CHẠY! ${productShortName} (${discTag}) chỉ còn ${remainingQuota} suất khóa RowVersion—chốt ngay kẻo hết!`;
    case 'deal-sealed':
      return `Chúc mừng các đơn vừa chốt! Xếp tầng Voucher Shop -10% + FreeShip -35K + Xu và bảo vệ Ký Quỹ Escrow 100%.`;
  }
}
