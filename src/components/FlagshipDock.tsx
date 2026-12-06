import { memo, useCallback, useRef, useState } from 'react';
import type { FlagshipWorkItem } from '../data/atelierContent';
import { computeGaussianDockLift, computeGaussianDockScale } from '../engines/mathUtils';
import { tactileAudio } from '../engines/tactileAudio';

interface FlagshipDockProps {
  works: FlagshipWorkItem[];
  onScrollToSection: (id: string) => void;
  onOpenCommandPalette: () => void;
  onOpenAskAi: () => void;
  onOpenWarRoom?: () => void;
}

const MONOGRAMS: Record<string, string> = {
  'tvt-studio': 'TVT',
  'aurora-fusion-tokamak': 'TK',
  'vortex-cfd-aero': 'VX',
  'chronos-horology': 'CH',
  'velox-ev-motors': 'EV',
  'aeroforge-digital-twin': 'AF',
  'helix-protein-forge': 'HX',
  'atlas-rail-etcs': 'AR',
  'stratos-drone-swarm': 'SD',
  'helios-climate-grid': 'HC',
  'quake-seismic-twin': 'QS',
  'gridpulse-vpp-energy': 'GP',
  'orbitalflow-saas': 'OF',
  'vectradoc-rag': 'VD',
  'fleetpulse-gis': 'FP',
  'medcore-ehr': 'MC',
  'helios-quant-terminal': 'HQ',
  aegispulse: 'AP',
  'tvt-tools': '38T',
  'verdict-graph': 'VG',
  'nexus-lake': 'NL',
  'maison-vera': 'MV',
  'aether-acoustics': 'AE',
  'atelier-canvas': 'AC',
  'lumina-medspa': 'LM',
  'kinetix-proptech': 'KX',
  'pulse-pos-fnb': 'POS',
};

interface DockEntry {
  id: string;
  monogram: string;
  tooltip: string;
  href?: string;
  accent?: boolean;
  onClick?: () => void;
}

export const FlagshipDock = memo(function FlagshipDock({
  works,
  onScrollToSection,
  onOpenCommandPalette,
  onOpenAskAi,
  onOpenWarRoom,
}: FlagshipDockProps) {
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const centersRef = useRef<number[]>([]);
  const lastMoveRef = useRef<number>(0);
  const [mouseX, setMouseX] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const flagshipEntries: DockEntry[] = works.slice(0, 9).map((w) => ({
    id: w.id,
    monogram: MONOGRAMS[w.id] ?? w.index,
    tooltip: `${w.title} ${w.version} ↗`,
    href: w.liveUrl,
  }));

  const utilityEntries: DockEntry[] = [
    ...(onOpenWarRoom
      ? [
          {
            id: 'dock-war-room',
            monogram: 'WAR',
            tooltip: '4-Domain Crisis War-Room',
            onClick: () => {
              tactileAudio.playLatch();
              onOpenWarRoom();
            },
          },
        ]
      : []),
    {
      id: 'dock-ai',
      monogram: 'AI',
      tooltip: 'Ask AI Twin & JD Fit (/)',
      onClick: () => {
        tactileAudio.playLatch();
        onOpenAskAi();
      },
    },
    {
      id: 'dock-lab',
      monogram: 'LAB',
      tooltip: 'Compute Lab',
      onClick: () => onScrollToSection('sec-lab'),
    },
    {
      id: 'dock-cv',
      monogram: 'CV',
      tooltip: 'CV & Contact',
      onClick: () => onScrollToSection('sec-dossier'),
    },
    {
      id: 'dock-cmd',
      monogram: '⌘K',
      tooltip: 'Command Palette',
      accent: true,
      onClick: () => {
        tactileAudio.playLatch();
        onOpenCommandPalette();
      },
    },
  ];

  const allEntries = [...flagshipEntries, ...utilityEntries];

  const cacheCenters = useCallback(() => {
    centersRef.current = itemRefs.current.map((el) => {
      if (!el) return -9999;
      const r = el.getBoundingClientRect();
      return r.left + r.width * 0.5;
    });
  }, []);

  const getScaleAndLift = useCallback(
    (index: number) => {
      if (mouseX === null) return { scale: 1, lift: 0 };
      const centerX = centersRef.current[index];
      if (centerX === undefined || centerX < -1000) return { scale: 1, lift: 0 };
      const dist = Math.abs(mouseX - centerX);
      const scale = computeGaussianDockScale(dist, 1.38, 68);
      const lift = computeGaussianDockLift(scale, 1.38, 8);
      return { scale, lift };
    },
    [mouseX]
  );

  const renderTile = (entry: DockEntry, idx: number) => {
    const { scale, lift } = getScaleAndLift(idx);
    const isHovered = hoveredId === entry.id;

    const tileStyle: React.CSSProperties = {
      transform: `translate3d(0, -${lift.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`,
      transformOrigin: 'center bottom',
      backgroundColor: entry.accent
        ? 'var(--fg-primary)'
        : isHovered
        ? 'var(--accent)'
        : 'var(--bg-panel)',
      color: entry.accent
        ? 'var(--bg-primary)'
        : isHovered
        ? '#ffffff'
        : 'var(--fg-primary)',
    };

    const commonClasses =
      'relative w-9 h-9 rounded-xl border border-[var(--hairline-strong)] font-mono-tech text-[10.5px] font-bold tracking-tight flex items-center justify-center shadow-[0_1px_2px_rgba(17,19,24,0.06)] transition-[transform,background-color,color,border-color] duration-150 ease-out cursor-pointer select-none';

    const tooltipEl = (
      <span
        role="tooltip"
        style={{
          opacity: isHovered ? 1 : 0,
          transform: isHovered ? 'translate(-50%, -8px)' : 'translate(-50%, 0px)',
        }}
        className="pointer-events-none absolute -top-9 left-1/2 whitespace-nowrap px-2.5 py-1 rounded-full liquid-glass font-mono-tech text-[10px] font-semibold text-[var(--fg-primary)] transition-all duration-150"
      >
        {entry.tooltip}
      </span>
    );

    if (entry.href) {
      return (
        <a
          key={entry.id}
          ref={(el) => {
            itemRefs.current[idx] = el;
          }}
          href={entry.href}
          target="_blank"
          rel="noreferrer"
          aria-label={entry.tooltip}
          onMouseEnter={() => {
            setHoveredId(entry.id);
            tactileAudio.playTick(1440);
          }}
          onMouseLeave={() => setHoveredId((prev) => (prev === entry.id ? null : prev))}
          style={tileStyle}
          className={commonClasses}
        >
          {tooltipEl}
          <span>{entry.monogram}</span>
        </a>
      );
    }

    return (
      <button
        key={entry.id}
        ref={(el) => {
          itemRefs.current[idx] = el;
        }}
        type="button"
        aria-label={entry.tooltip}
        onClick={entry.onClick}
        onMouseEnter={() => {
          setHoveredId(entry.id);
          tactileAudio.playTick(1380);
        }}
        onMouseLeave={() => setHoveredId((prev) => (prev === entry.id ? null : prev))}
        style={tileStyle}
        className={commonClasses}
      >
        {tooltipEl}
        <span>{entry.monogram}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Quick Launch Dock"
      data-testid="flagship-dock"
      onPointerEnter={cacheCenters}
      onPointerMove={(ev) => {
        const now = performance.now();
        if (now - lastMoveRef.current < 32) return;
        lastMoveRef.current = now;
        if (centersRef.current.length === 0) cacheCenters();
        setMouseX(ev.clientX);
      }}
      onPointerLeave={() => {
        setMouseX(null);
        setHoveredId(null);
      }}
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 hidden md:flex items-end gap-1.5 px-2.5 py-1.5 rounded-2xl liquid-glass"
    >
      {flagshipEntries.map((entry, idx) => renderTile(entry, idx))}

      <span
        aria-hidden="true"
        className="w-px h-5 mx-0.5 self-center bg-[var(--hairline-strong)]"
      />

      {utilityEntries.map((entry, idx) =>
        renderTile(entry, flagshipEntries.length + idx)
      )}

      {/* Keep reference array aligned */}
      <span className="hidden">{allEntries.length}</span>
    </nav>
  );
});
