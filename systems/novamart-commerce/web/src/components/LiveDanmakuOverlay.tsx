import type { DanmakuItem } from '../engines/danmakuEngine';

interface LiveDanmakuOverlayProps {
  readonly items: readonly DanmakuItem[];
  readonly enabled: boolean;
  readonly compact?: boolean;
}

/**
 * Zero-GC GPU-composited floating viewer Danmaku & Live Purchase Toast overlay.
 * Positioned along upper/side lanes so MC Bao Tram's face and lifted 3D product stay 100% unobstructed.
 */
export function LiveDanmakuOverlay({ items, enabled, compact = false }: LiveDanmakuOverlayProps) {
  if (!enabled || items.length === 0) return null;

  const recentStream = items.slice(-6);
  const latestPurchaseOrCampaign = [...items]
    .reverse()
    .find((it) => it.kind === 'purchase' || it.kind === 'campaign');

  return (
    <div
      className={`nm-danmaku-layer ${compact ? 'nm-danmaku-compact' : ''}`}
      data-testid="live-danmaku-overlay"
      aria-live="polite"
    >
      {/* Upper floating comment lanes (pure CSS translate3d, zero glass blur) */}
      <div className="nm-danmaku-lanes" aria-hidden="true">
        {recentStream.map((item, idx) => (
          <div
            key={item.id}
            className={`nm-danmaku-pill kind-${item.kind} lane-${item.lane}`}
            style={{
              animationDelay: `${-(idx * 2.1)}s`,
              animationDuration: `${11 + (item.lane * 1.8)}s`,
            }}
          >
            {item.badge && <span className="nm-dmk-badge">{item.badge}</span>}
            <strong className="nm-dmk-author">{item.author}</strong>
            <span className="nm-dmk-text">{item.text}</span>
          </div>
        ))}
      </div>

      {/* Live Purchase / Campaign Toast anchored unobtrusively on left edge */}
      {latestPurchaseOrCampaign && (
        <div
          key={latestPurchaseOrCampaign.id}
          className={`nm-live-purchase-toast kind-${latestPurchaseOrCampaign.kind}`}
          data-testid="live-purchase-toast"
        >
          <span className="nm-toast-dot" />
          <span className="nm-toast-tag">
            {latestPurchaseOrCampaign.badge ??
              (latestPurchaseOrCampaign.kind === 'campaign' ? 'FLASH LIVE' : 'ORDER')}
          </span>
          <span className="nm-toast-copy">
            {latestPurchaseOrCampaign.kind === 'campaign'
              ? latestPurchaseOrCampaign.text
              : `${latestPurchaseOrCampaign.author} ${latestPurchaseOrCampaign.text}`}
          </span>
        </div>
      )}
    </div>
  );
}
