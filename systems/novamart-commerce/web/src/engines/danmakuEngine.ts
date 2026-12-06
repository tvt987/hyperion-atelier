import type { Lang } from '../engine/types';

export type DanmakuKind = 'chat' | 'purchase' | 'campaign' | 'host';

export interface DanmakuItem {
  readonly id: string;
  readonly lane: 0 | 1 | 2;
  readonly kind: DanmakuKind;
  readonly author: string;
  readonly text: string;
  readonly badge?: string;
  readonly createdAtMs: number;
}

export const MAX_DANMAKU_ITEMS = 18;
export const DANMAKU_LANE_COUNT = 3;

export function createInitialDanmakuSeed(lang: Lang, nowMs = 1765050000000): DanmakuItem[] {
  if (lang === 'en') {
    return [
      {
        id: 'dmk-seed-1',
        lane: 0,
        kind: 'purchase',
        author: 'Minh T.',
        text: 'just locked 1x NovaPods Studio ANC -45%',
        badge: 'DEAL',
        createdAtMs: nowMs,
      },
      {
        id: 'dmk-seed-2',
        lane: 1,
        kind: 'chat',
        author: 'Lan A.',
        text: 'Can MC hold up the Rose Copper colorway closer?',
        createdAtMs: nowMs + 100,
      },
      {
        id: 'dmk-seed-3',
        lane: 2,
        kind: 'purchase',
        author: 'Khanh D.',
        text: 'stacked Shop -10% + FreeShip -35K + NovaXu!',
        badge: 'STACKED',
        createdAtMs: nowMs + 200,
      },
      {
        id: 'dmk-seed-4',
        lane: 0,
        kind: 'host',
        author: 'MC Bao Tram',
        text: 'Flash Drop 99s open—RowVersion lock prevents oversell!',
        badge: 'LIVE',
        createdAtMs: nowMs + 300,
      },
    ];
  }

  return [
    {
      id: 'dmk-seed-1',
      lane: 0,
      kind: 'purchase',
      author: 'Minh T.',
      text: 'vừa chốt 1x Tai nghe ANC -45%',
      badge: 'CHỐT ĐƠN',
      createdAtMs: nowMs,
    },
    {
      id: 'dmk-seed-2',
      lane: 1,
      kind: 'chat',
      author: 'Lan A.',
      text: 'MC cầm gần màu Titan Đồng Hồng giúp mình xem nhé!',
      createdAtMs: nowMs + 100,
    },
    {
      id: 'dmk-seed-3',
      lane: 2,
      kind: 'purchase',
      author: 'Khánh D.',
      text: 'vừa xếp tầng Shop -10% + FreeShip -35K + NovaXu!',
      badge: 'XẾP TẦNG',
      createdAtMs: nowMs + 200,
    },
    {
      id: 'dmk-seed-4',
      lane: 0,
      kind: 'host',
      author: 'MC Bảo Trâm',
      text: 'Đang mở Flash Drop 99s — khóa suất RowVersion chống hụt đơn!',
      badge: 'MC LIVE',
      createdAtMs: nowMs + 300,
    },
  ];
}

export function enqueueDanmaku(
  queue: readonly DanmakuItem[],
  incoming: Omit<DanmakuItem, 'lane'>,
  maxItems = MAX_DANMAKU_ITEMS,
): DanmakuItem[] {
  const safeCap = Math.max(1, Math.min(60, Math.floor(maxItems)));
  const lastLane = queue.length > 0 ? queue[queue.length - 1].lane : 2;
  const nextLane = ((lastLane + 1) % DANMAKU_LANE_COUNT) as 0 | 1 | 2;
  const item: DanmakuItem = {
    ...incoming,
    lane: nextLane,
  };
  const merged = [...queue, item];
  if (merged.length <= safeCap) return merged;
  return merged.slice(merged.length - safeCap);
}

export function formatPurchaseToast(params: {
  readonly buyerName: string;
  readonly quantity: number;
  readonly productShortName: string;
  readonly discountPercent: number;
  readonly lang: Lang;
}): string {
  const shortBuyer = formatCompactBuyerName(params.buyerName);
  const qty = Math.max(1, Math.round(params.quantity));
  const discPart = params.discountPercent > 0 ? ` -${Math.round(params.discountPercent)}%` : '';
  if (params.lang === 'en') {
    return `${shortBuyer} just ordered ${qty}x ${params.productShortName}${discPart}`;
  }
  return `${shortBuyer} vừa chốt ${qty}x ${params.productShortName}${discPart}`;
}

export function formatCompactBuyerName(rawName: string): string {
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Khách Live';
  const parts = cleaned.split(' ');
  if (parts.length === 1) return parts[0].slice(0, 14);
  const last = parts[parts.length - 1];
  const firstInitial = parts[0].charAt(0).toUpperCase();
  return `${last} ${firstInitial}.`;
}
