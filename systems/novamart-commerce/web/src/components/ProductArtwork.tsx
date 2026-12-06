import type { MarketplaceProduct } from '../engine/types';

interface ProductArtworkProps {
  readonly product: MarketplaceProduct;
  readonly className?: string;
}

/**
 * High-contrast studio-lit vector product renderers (0 external CDN dependencies, 0 SVG blur filters).
 */
export function ProductArtwork({ product, className = '' }: ProductArtworkProps) {
  const cw = product.colorways[0];
  const p = cw.primaryHex;
  const a = cw.accentHex;
  const s = cw.surfaceHex;

  return (
    <div className={`nm-artwork ${className}`} style={{ background: product.artworkTone }}>
      <svg viewBox="0 0 240 190" className="nm-artwork-svg" aria-hidden="true">
        <defs>
          <radialGradient id={`bg-${product.id}`} cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="100%" stopColor={product.artworkTone} stopOpacity="0.1" />
          </radialGradient>
        </defs>
        <rect width="240" height="190" fill={`url(#bg-${product.id})`} />
        <ellipse cx="120" cy="156" rx="68" ry="12" fill="rgba(15,23,42,0.09)" />

        {product.model3d === 'headphones' && (
          <g transform="translate(120,94)">
            <path d="M-54,8 C-54,-46 54,-46 54,8" fill="none" stroke={p} strokeWidth="14" strokeLinecap="round" />
            <path d="M-40,-20 C-22,-36 22,-36 40,-20" fill="none" stroke={s} strokeWidth="7" strokeLinecap="round" />
            <rect x="-66" y="4" width="24" height="44" rx="12" fill={p} />
            <rect x="-52" y="8" width="12" height="36" rx="6" fill={s} />
            <circle cx="-55" cy="26" r="6" fill="none" stroke={a} strokeWidth="3" />
            <rect x="42" y="4" width="24" height="44" rx="12" fill={p} />
            <rect x="40" y="8" width="12" height="36" rx="6" fill={s} />
            <circle cx="55" cy="26" r="6" fill="none" stroke={a} strokeWidth="3" />
          </g>
        )}

        {product.model3d === 'sneaker' && (
          <g transform="translate(120,104) rotate(-8)">
            <path d="M-76,18 Q-80,4 -64,-18 L-34,-34 Q-16,-14 6,-16 L66,4 Q82,12 76,26 Z" fill={p} />
            <path d="M-78,24 Q0,38 78,24 L74,36 Q0,48 -74,34 Z" fill={s} stroke="#CBD5E1" strokeWidth="2" />
            <path d="M-64,23 L68,21" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
            <path d="M-36,4 L42,-4" stroke={a} strokeWidth="7" strokeLinecap="round" />
            <path d="M-24,-18 L-10,-16 M-12,-12 L2,-10 M0,-6 L14,-4" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          </g>
        )}

        {product.model3d === 'smartwatch' && (
          <g transform="translate(120,94)">
            <rect x="-24" y="-66" width="48" height="34" rx="8" fill={s} />
            <rect x="-24" y="32" width="48" height="34" rx="8" fill={s} />
            <rect x="-36" y="-40" width="72" height="80" rx="18" fill={p} stroke="#94A3B8" strokeWidth="3" />
            <rect x="-28" y="-32" width="56" height="64" rx="13" fill="#090D16" />
            <circle cx="0" cy="-2" r="20" fill="none" stroke={a} strokeWidth="4.5" strokeDasharray="96 30" />
            <circle cx="0" cy="-2" r="13" fill="none" stroke="#10B981" strokeWidth="4" strokeDasharray="62 24" />
            <rect x="36" y="-14" width="7" height="18" rx="3" fill={a} />
          </g>
        )}

        {product.model3d === 'espresso' && (
          <g transform="translate(120,96)">
            <rect x="-46" y="-50" width="92" height="92" rx="10" fill={p} stroke="#94A3B8" strokeWidth="2" />
            <rect x="-50" y="-52" width="100" height="28" rx="8" fill={s} />
            <circle cx="0" cy="-38" r="10" fill="#FAF6EE" stroke="#1E293B" strokeWidth="2" />
            <line x1="0" y1="-38" x2="6" y2="-43" stroke={a} strokeWidth="2.5" strokeLinecap="round" />
            <rect x="-14" y="-16" width="28" height="10" rx="3" fill="#475569" />
            <line x1="14" y1="-11" x2="46" y2="-11" stroke="#7C2D12" strokeWidth="6" strokeLinecap="round" />
            <rect x="-15" y="10" width="30" height="24" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
            <rect x="-12" y="12" width="24" height="5" rx="2" fill="#92400E" />
            <rect x="-52" y="38" width="104" height="12" rx="4" fill={s} />
          </g>
        )}

        {product.model3d === 'speaker' && (
          <g transform="translate(120,94)">
            <rect x="-42" y="-50" width="84" height="100" rx="22" fill={p} />
            <ellipse cx="0" cy="-46" rx="40" ry="11" fill={s} stroke={a} strokeWidth="3.5" />
            <ellipse cx="0" cy="-46" rx="18" ry="5" fill="#CBD5E1" />
            <ellipse cx="0" cy="46" rx="40" ry="10" fill="#CBD5E1" />
            <line x1="-40" y1="0" x2="40" y2="0" stroke={a} strokeWidth="3" opacity="0.85" />
            <circle cx="0" cy="0" r="14" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
          </g>
        )}

        {product.model3d === 'perfume' && (
          <g transform="translate(120,96)">
            <rect x="-16" y="-62" width="32" height="22" rx="6" fill={a} />
            <rect x="-10" y="-40" width="20" height="12" fill="#CBD5E1" />
            <rect x="-38" y="-28" width="76" height="80" rx="14" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="3" />
            <rect x="-30" y="-14" width="60" height="58" rx="10" fill={p} opacity="0.85" />
            <rect x="-20" y="0" width="40" height="28" rx="4" fill="#FAF6F0" />
            <line x1="-12" y1="11" x2="12" y2="11" stroke="#1E293B" strokeWidth="2.5" />
            <line x1="-8" y1="19" x2="8" y2="19" stroke={a} strokeWidth="2" />
          </g>
        )}
      </svg>
    </div>
  );
}
