import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INITIAL_PRODUCTS } from '../../engine/catalogData';
import { calculateCartQuote } from '../../engine/marketplaceEngine';
import {
  DANMAKU_LANE_COUNT,
  MAX_DANMAKU_ITEMS,
  createInitialDanmakuSeed,
  enqueueDanmaku,
  formatCompactBuyerName,
  formatPurchaseToast,
} from '../danmakuEngine';
import {
  AUTO_CYCLE_INTERVAL_SEC,
  LIVE_SHOW_BEATS,
  SKU_PICKUP_PULSE_SEC,
  advanceDirectorTick,
  buildDirectorPitchLine,
  computeEffectivePickupBlend,
  createInitialDirectorState,
  getNextShowBeatId,
  getShowBeatSpec,
  selectShowBeat,
  toggleDirectorAutoCycle,
  triggerSkuPickupChoreography,
} from '../liveShowDirector';
import { createLiveStudioAudioEngine } from '../liveStudioAudio';
import {
  buildLineByLineDiscountBreakdown,
  generateCheckoutIdempotencyToken,
  launchFlashSaleCampaign,
  tryConsumeIdempotencyToken,
} from '../v5CommerceEngine';

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = resolve(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === '__tests__') continue;
      walkFiles(full, out);
    } else if (/\.(ts|tsx|css)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

describe('NovaMart Live v5.0 Enterprise — Core Engines & Living World Director', () => {
  it('stacks Shop (-10%) + Platform + Platform FreeShip (-35,000₫) + Loyalty Coins deterministically with 409 anti-double-spend token', () => {
    const quote = calculateCartQuote({
      lines: [
        {
          shopId: 'shop-audio',
          productId: 'novapods-anc',
          unitPriceVnd: 2_000_000,
          quantity: 1,
          shippingFeeVnd: 35_000,
        },
        {
          shopId: 'shop-sport',
          productId: 'aerostride-carbon',
          unitPriceVnd: 1_500_000,
          quantity: 1,
          shippingFeeVnd: 35_000,
        },
      ],
      shopVoucherIds: {
        'shop-audio': 'SHOP-VIP-10PCT',
        'shop-sport': 'SHOP-VIP-10PCT',
      },
      platformVoucherId: 'NOVA-MEGA-10PCT',
      freeshipVoucherId: 'FREESHIP-PLATFORM-35K',
      useNovaXu: true,
      availableNovaXu: 65_000,
    });

    // Shop -10%: 200,000 + 150,000 = 350,000
    expect(quote.shopDiscountVnd).toBe(350_000);
    // Platform 10% capped at 200,000 on remaining 3,150,000 = 200,000
    expect(quote.platformDiscountVnd).toBe(200_000);
    // Platform FreeShip -35,000 on 70,000 total shipping = 35,000
    expect(quote.freeshipDiscountVnd).toBe(35_000);
    // Loyalty coins: 65,000 (within 20% cap of 2,950,000)
    expect(quote.novaXuDiscountVnd).toBe(65_000);
    // Exact integer VND conservation invariant
    expect(quote.totalSavingsVnd).toBe(650_000);
    expect(quote.grandTotalVnd).toBe(3_500_000 + 70_000 - 650_000);

    const breakdown = buildLineByLineDiscountBreakdown({
      quote,
      platformVoucherCode: 'NOVA-MEGA-10PCT',
      freeshipVoucherCode: 'FREESHIP-PLATFORM-35K',
      useNovaXu: true,
      lang: 'vi',
    });
    expect(breakdown).toHaveLength(7);
    expect(breakdown.find((l) => l.id === 'layer-1-shop')?.amountVnd).toBe(-350_000);
    expect(breakdown.find((l) => l.id === 'layer-3-freeship')?.amountVnd).toBe(-35_000);
    expect(breakdown.find((l) => l.id === 'layer-4-coins')?.amountVnd).toBe(-65_000);
    expect(breakdown.find((l) => l.id === 'grand-total')?.amountVnd).toBe(quote.grandTotalVnd);

    // Anti-double-spend deterministic idempotency token + 409 duplicate replay guard
    const tokenA = generateCheckoutIdempotencyToken({
      buyerEmail: 'buyer@novamart.vn',
      cartSignature: 'aerostride-carbon:1,novapods-anc:1',
      grandTotalVnd: quote.grandTotalVnd,
      voucherCodes: ['SHOP-VIP-10PCT', 'FREESHIP-PLATFORM-35K', 'NOVA-MEGA-10PCT'],
      nonce: 1,
    });
    const tokenSame = generateCheckoutIdempotencyToken({
      buyerEmail: 'BUYER@NOVAMART.VN',
      cartSignature: 'aerostride-carbon:1,novapods-anc:1',
      grandTotalVnd: quote.grandTotalVnd,
      voucherCodes: ['NOVA-MEGA-10PCT', 'SHOP-VIP-10PCT', 'FREESHIP-PLATFORM-35K'],
      nonce: 1,
    });
    expect(tokenA).toBe(tokenSame);
    expect(tokenA.startsWith('IDEM-NM5-')).toBe(true);

    const firstAttempt = tryConsumeIdempotencyToken(new Set(), tokenA);
    expect(firstAttempt.accepted).toBe(true);
    expect(firstAttempt.status).toBe(200);

    const replayAttempt = tryConsumeIdempotencyToken(firstAttempt.nextConsumed, tokenA);
    expect(replayAttempt.accepted).toBe(false);
    expect(replayAttempt.status).toBe(409);
    expect(replayAttempt.reason).toBe('DUPLICATE_IDEMPOTENCY_KEY');
  });

  it('launches Seller Flash-Sale campaigns LIVE into catalog & broadcast stream with strict validation', () => {
    const targetSku = INITIAL_PRODUCTS[6]; // mechkey-75-pro (not originally Flash Sale or Live pinned)
    expect(targetSku.isFlashSale).toBe(false);

    const res = launchFlashSaleCampaign(
      INITIAL_PRODUCTS,
      {
        productId: targetSku.id,
        discountPercent: 50,
        stockCap: 40,
        durationMinutes: 1,
        campaignTitle: 'Flash Blitz 99s NovaKey',
      },
      1,
      '20:15',
    );

    expect(res.valid).toBe(true);
    expect(res.campaign?.campaignId).toBe('CMP-FS-001');
    expect(res.campaign?.discountPercent).toBe(50);
    expect(res.campaign?.flashPriceVnd).toBe(1_095_000);
    expect(res.countdownSeconds).toBe(99);
    expect(res.updatedProducts?.[0].id).toBe(targetSku.id);
    expect(res.updatedProducts?.[0].isFlashSale).toBe(true);
    expect(res.updatedProducts?.[0].livePinned).toBe(true);
    expect(res.updatedProducts?.[0].flashSaleQuota).toBe(40);
    expect(res.updatedProducts?.[0].flashSaleSold).toBe(0);
    expect(res.updatedProducts?.[0].rowVersion).toBe(targetSku.rowVersion + 1);
    expect(res.liveBroadcastMessage?.vi).toContain('-50%');

    // Reject invalid bounds & missing SKU
    expect(
      launchFlashSaleCampaign(INITIAL_PRODUCTS, {
        productId: 'non-existent-sku',
        discountPercent: 30,
        stockCap: 20,
        durationMinutes: 15,
      }).valid,
    ).toBe(false);

    expect(
      launchFlashSaleCampaign(INITIAL_PRODUCTS, {
        productId: targetSku.id,
        discountPercent: 95,
        stockCap: 20,
        durationMinutes: 15,
      }).valid,
    ).toBe(false);
  });

  it('enforces bounded Live Danmaku queue size, non-colliding lanes, and purchase toast formatting', () => {
    let queue = createInitialDanmakuSeed('vi');
    expect(queue.length).toBeGreaterThanOrEqual(4);

    for (let i = 0; i < 30; i++) {
      queue = enqueueDanmaku(
        queue,
        {
          id: `dmk-test-${i}`,
          kind: i % 2 === 0 ? 'chat' : 'purchase',
          author: `User${i}`,
          text: `Comment #${i}`,
          createdAtMs: 1000 + i,
        },
        MAX_DANMAKU_ITEMS,
      );
    }

    expect(queue).toHaveLength(MAX_DANMAKU_ITEMS);
    // Verify consecutive items never collide on the same lane
    for (let i = 1; i < queue.length; i++) {
      expect(queue[i].lane).toBe((queue[i - 1].lane + 1) % DANMAKU_LANE_COUNT);
    }

    expect(formatCompactBuyerName('Trương Văn Minh')).toBe('Minh T.');
    const viToast = formatPurchaseToast({
      buyerName: 'Trương Minh',
      quantity: 1,
      productShortName: 'Tai nghe ANC',
      discountPercent: 50,
      lang: 'vi',
    });
    expect(viToast).toBe('Minh T. vừa chốt 1x Tai nghe ANC -50%');

    const enToast = formatPurchaseToast({
      buyerName: 'Trương Minh',
      quantity: 2,
      productShortName: 'NovaPods ANC',
      discountPercent: 45,
      lang: 'en',
    });
    expect(enToast).toBe('Minh T. just ordered 2x NovaPods ANC -45%');
  });

  it('drives MC Bao Tram 4-phase Live Show Choreography Director, SKU pickup pulse, and Auto-Cycle transitions', () => {
    expect(LIVE_SHOW_BEATS).toHaveLength(4);
    expect(getShowBeatSpec('product-closeup').pickupBlend).toBe(1.0);
    expect(getShowBeatSpec('flash-drop').pickupBlend).toBeGreaterThan(0.8);
    expect(getNextShowBeatId('deal-sealed')).toBe('welcome-pitch');

    let state = createInitialDirectorState('novapods-anc');
    expect(state.activeBeat).toBe('welcome-pitch');
    expect(state.autoCycle).toBe(true);
    expect(computeEffectivePickupBlend(state)).toBe(0);

    // Pinning a new SKU immediately activates MC product-pickup closeup choreography
    state = triggerSkuPickupChoreography(state, 'aerostride-carbon');
    expect(state.activeBeat).toBe('product-closeup');
    expect(state.pickupPulseRemainingSec).toBe(SKU_PICKUP_PULSE_SEC);
    expect(computeEffectivePickupBlend(state)).toBe(1.0);

    // Selecting Flash Drop 99s resets beat elapsed timer and updates pitch line
    state = selectShowBeat(state, 'flash-drop');
    expect(state.activeBeat).toBe('flash-drop');
    const pitch = buildDirectorPitchLine({
      beatId: state.activeBeat,
      productShortName: 'AeroStride Carbon X',
      discountPct: 42,
      remainingQuota: 11,
      lang: 'vi',
    });
    expect(pitch).toContain('FLASH DROP 99S');
    expect(pitch).toContain('11');

    // Auto-cycle advances to Deal Sealed after AUTO_CYCLE_INTERVAL_SEC
    for (let i = 0; i < Math.ceil(AUTO_CYCLE_INTERVAL_SEC / 0.2) + 1; i++) {
      state = advanceDirectorTick(state, 0.2);
    }
    expect(state.activeBeat).toBe('deal-sealed');

    // Toggling auto-cycle OFF freezes beat transitions
    state = toggleDirectorAutoCycle(state);
    expect(state.autoCycle).toBe(false);
    for (let i = 0; i < 40; i++) {
      state = advanceDirectorTick(state, 0.25);
    }
    expect(state.activeBeat).toBe('deal-sealed');
  });

  it('keeps LiveStudioAudioEngine muted by default, auto-mutes on Docs/hidden, and falls back gracefully without Web Audio', () => {
    // 1. Graceful fallback in Node/no-AudioContext environment
    const fallbackEngine = createLiveStudioAudioEngine({
      createContext: () => null,
      isDocumentHidden: () => false,
    });
    expect(fallbackEngine.isEnabled()).toBe(false);
    expect(fallbackEngine.playCue('add-to-cart')).toBe(false);
    fallbackEngine.setEnabled(true);
    expect(fallbackEngine.isEnabled()).toBe(true);
    expect(fallbackEngine.playCue('order-confirmed')).toBe(false);

    // 2. Full mock AudioContext verifying default-muted, opt-in playback, Docs auto-mute & visibility auto-mute
    let hidden = false;
    let oscStarts = 0;
    const mockCtx = {
      state: 'running',
      currentTime: 0,
      destination: {} as AudioNode,
      resume: () => {
        mockCtx.state = 'running';
      },
      suspend: () => {
        mockCtx.state = 'suspended';
      },
      close: () => {
        mockCtx.state = 'closed';
      },
      createOscillator: () =>
        ({
          type: 'sine',
          frequency: {
            setValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
          start: () => {
            oscStarts += 1;
          },
          stop: () => {},
        }) as unknown as OscillatorNode,
      createGain: () =>
        ({
          gain: {
            setValueAtTime: () => {},
            linearRampToValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
        }) as unknown as GainNode,
    };

    const audio = createLiveStudioAudioEngine({
      createContext: () => mockCtx,
      isDocumentHidden: () => hidden,
    });

    // Muted by default
    expect(audio.isEnabled()).toBe(false);
    expect(audio.playCue('countdown-tick')).toBe(false);
    expect(oscStarts).toBe(0);

    // Opt-in ON plays cues cleanly
    audio.setEnabled(true);
    expect(audio.playCue('add-to-cart')).toBe(true);
    expect(audio.playCue('order-confirmed')).toBe(true);
    expect(audio.playCue('dispute-resolved')).toBe(true);
    expect(audio.getPlayedCount()).toBe(3);
    expect(oscStarts).toBe(1 + 3 + 2);

    // Auto-muted when Docs modal opens
    audio.setSuspendedByModal(true);
    expect(audio.canPlayNow()).toBe(false);
    expect(audio.playCue('countdown-tick')).toBe(false);
    audio.setSuspendedByModal(false);
    expect(audio.canPlayNow()).toBe(true);

    // Auto-muted when document.hidden === true
    hidden = true;
    audio.syncVisibility();
    expect(audio.canPlayNow()).toBe(false);
    expect(audio.playCue('beat-transition')).toBe(false);

    audio.dispose();
    expect(audio.isEnabled()).toBe(false);
  });

  it('enforces zero UI emojis/dingbats, zero PointLight, zero backdrop-filter, and zero XSS sinks across production source', () => {
    const srcRoot = resolve(process.cwd(), 'src');
    const files = [...walkFiles(srcRoot), resolve(process.cwd(), 'index.html')];
    const forbiddenEmojiOrDingbat = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const file of files) {
      const content = readFileSync(file, 'utf-8');
      expect(forbiddenEmojiOrDingbat.test(content), `No emoji/dingbat in ${file}`).toBe(false);
      expect(content.includes('new THREE.PointLight'), `No PointLight in ${file}`).toBe(false);
      expect(content.includes('backdrop-filter'), `No backdrop-filter in ${file}`).toBe(false);
      expect(content.includes('dangerouslySetInnerHTML'), `No dangerouslySetInnerHTML in ${file}`).toBe(false);
      expect(content.includes('.innerHTML'), `No innerHTML in ${file}`).toBe(false);
    }
  });
});
