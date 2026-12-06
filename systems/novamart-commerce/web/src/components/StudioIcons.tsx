export function IconBolt({ size = 14 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden="true" className="nm-svg-ico">
      <path d="M9.4 1.2L3.1 9.1h4.1L6.6 14.8l6.3-7.9H8.8l.6-5.7z" />
    </svg>
  );
}

export function IconStar({ size = 12 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden="true" className="nm-svg-ico">
      <path d="M8 1.3l2.06 4.17 4.6.67-3.33 3.24.79 4.58L8 11.8l-4.12 2.16.79-4.58L1.34 6.14l4.6-.67L8 1.3z" />
    </svg>
  );
}

export function IconCheck({ size = 12 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true" className="nm-svg-ico">
      <path d="M3 8.4l3.2 3.2L13 4.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconClose({ size = 13 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="nm-svg-ico">
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
    </svg>
  );
}

export function IconHeart({ size = 13 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden="true" className="nm-svg-ico">
      <path d="M8 14.1s-5.7-3.6-5.7-7.7A3.2 3.2 0 0 1 8 4.4a3.2 3.2 0 0 1 5.7 2c0 4.1-5.7 7.7-5.7 7.7z" />
    </svg>
  );
}

export function IconSoundOn({ size = 13 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className="nm-svg-ico">
      <path d="M2.5 6.2h2.6l3.4-2.8v9.2L5.1 9.8H2.5V6.2z" fill="currentColor" stroke="none" />
      <path d="M10.7 5.5a3.5 3.5 0 0 1 0 5M12.5 3.6a6 6 0 0 1 0 8.8" strokeLinecap="round" />
    </svg>
  );
}

export function IconSoundOff({ size = 13 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className="nm-svg-ico">
      <path d="M2.5 6.2h2.6l3.4-2.8v9.2L5.1 9.8H2.5V6.2z" fill="currentColor" stroke="none" />
      <path d="M10.6 5.6l3.8 4.8M14.4 5.6l-3.8 4.8" strokeLinecap="round" />
    </svg>
  );
}

export function IconDanmaku({ size = 13 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" className="nm-svg-ico">
      <rect x="1.8" y="3" width="12.4" height="10" rx="2.2" />
      <path d="M4.2 6.3h4.5M7.2 9.7h4.6" strokeLinecap="round" />
    </svg>
  );
}
