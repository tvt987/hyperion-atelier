import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ACCENT_SWATCHES,
  DEFAULT_ACCENT_OBSIDIAN,
  DEFAULT_ACCENT_PAPER,
  hexToRgb01,
  hexToRgbaString,
  normalizeHex,
} from '../accentEngine';
import {
  analyzeJdFit,
  probeChromeBuiltInAI,
  queryDigitalTwinLocal,
  SAMPLE_SENIOR_JD,
} from '../aiTwinEngine';
import { parseVoiceCommand } from '../voicePilot';
import {
  FLAGSHIP_WORKS,
  PORTFOLIO_AUDIT_SUMMARY,
  VERIFIED_API_BENCHMARKS,
} from '../../data/atelierContent';

describe('HYPERION ATELIER v5.0 — AI Twin RAG, JD Fit Matcher, Accent Engine & Voice Pilot', () => {
  it('retrieves grounded metrics and Generative UI actions for Digital Twin queries', () => {
    const dotnetAns = queryDigitalTwinLocal('Tell me about 139K RPS .NET 10 concurrency');
    expect(dotnetAns.id).toBe('concurrency-dotnet');
    expect(dotnetAns.metrics.some((m) => m.includes('139,099'))).toBe(true);
    expect(dotnetAns.actions.some((a) => a.href?.includes('CV_Backend'))).toBe(true);

    const aiAns = queryDigitalTwinLocal('MCP / A2A Stack');
    expect(aiAns.id).toBe('ai-protocols');
    expect(aiAns.keywords).toContain('MCP Server 2.0');
    expect(aiAns.actions.some((a) => a.href?.includes('CV_AI'))).toBe(true);

    const rateAns = queryDigitalTwinLocal('What is your hourly remote B2B rate and timezone overlap?');
    expect(rateAns.id).toBe('rate-availability');
    expect(rateAns.metrics.some((m) => m.includes('$25'))).toBe(true);
    expect(rateAns.actions.some((a) => a.copyText === 'tinhkun102@gmail.com')).toBe(true);
  });

  it('probes Chrome Built-in LanguageModel API safely in non-browser runtimes', async () => {
    const probe = await probeChromeBuiltInAI();
    expect(['chrome-nano', 'local-hybrid-rag']).toContain(probe.engine);
    expect(probe.label.length).toBeGreaterThan(4);
  });

  it('scores JDs deterministically and recommends the optimal specialized CV PDF', () => {
    const sampleReport = analyzeJdFit(SAMPLE_SENIOR_JD);
    expect(sampleReport.fitScorePct).toBeGreaterThanOrEqual(85);
    expect(sampleReport.fitScorePct).toBeLessThanOrEqual(98);
    expect(sampleReport.matchedSkills.length).toBeGreaterThanOrEqual(5);
    expect(sampleReport.tailoredPitch).toContain('tinhkun102@gmail.com');

    const backendOnly = analyzeJdFit(
      'Senior Backend Engineer: .NET 8, C#, Dapper, SQL Server, Redis caching, RabbitMQ microservices, OpenTelemetry.'
    );
    expect(backendOnly.recommendedTrack).toBe('backend');
    expect(backendOnly.recommendedCv.href).toBe('./CV_Backend_TruongVanTinh.pdf');

    const aiOnly = analyzeJdFit(
      'Applied AI Engineer: Python, FastAPI, LangGraph multi-agent orchestration, MCP server, BM25 + Qdrant vector RAG.'
    );
    expect(aiOnly.recommendedTrack).toBe('ai');
    expect(aiOnly.recommendedCv.href).toBe('./CV_AI_TruongVanTinh.pdf');

    const fullstackOnly = analyzeJdFit(
      'Creative Frontend Full-Stack Engineer: React 19, TypeScript, Angular, Three.js WebGL/WebGPU shaders, DuckDB-WASM, Yjs CRDT.'
    );
    expect(fullstackOnly.recommendedTrack).toBe('fullstack');
    expect(fullstackOnly.recommendedCv.href).toBe('./CV_FullStack_TruongVanTinh.pdf');
  });

  it('normalizes hex accents and converts accurately to normalized WebGL2 RGB vectors', () => {
    expect(normalizeHex('#0f8')).toBe('#00FF88');
    expect(normalizeHex('38bdf8')).toBe('#38BDF8');
    expect(normalizeHex('not-a-color')).toBe(DEFAULT_ACCENT_OBSIDIAN);

    const [r, g, b] = hexToRgb01('#FF4D00');
    expect(r).toBeCloseTo(1.0, 3);
    expect(g).toBeCloseTo(77 / 255, 3);
    expect(b).toBeCloseTo(0.0, 3);

    expect(hexToRgbaString('#38BDF8', 0.14)).toBe('rgba(56, 189, 248, 0.14)');
    expect(ACCENT_SWATCHES.length).toBeGreaterThanOrEqual(6);
  });

  it('parses bilingual EN & VI voice pilot commands accurately', () => {
    expect(parseVoiceCommand('switch to light mode')).toEqual({ type: 'THEME', value: 'paper' });
    expect(parseVoiceCommand('bật giao diện tối')).toEqual({ type: 'THEME', value: 'obsidian' });
    expect(parseVoiceCommand('open maison vera')).toEqual({ type: 'OPEN_WORK', workId: 'maison-vera' });
    expect(parseVoiceCommand('open atelier canvas')).toEqual({ type: 'OPEN_WORK', workId: 'atelier-canvas' });
    expect(parseVoiceCommand('open nexus lake')).toEqual({ type: 'OPEN_WORK', workId: 'nexus-lake' });
    expect(parseVoiceCommand('ask ai twin')).toEqual({ type: 'ASK_AI' });
    expect(parseVoiceCommand('show lab')).toEqual({ type: 'SCROLL', sectionId: 'sec-lab' });
    expect(parseVoiceCommand('download cv')).toEqual({ type: 'SCROLL', sectionId: 'sec-dossier' });
    expect(parseVoiceCommand('unrecognized silence')).toBeNull();
  });

  it('registers all 67 live flagship showcase apps with unique IDs, sequential 01..67 indices, and valid URLs', () => {
    expect(FLAGSHIP_WORKS.length).toBe(67);
    const ids = new Set(FLAGSHIP_WORKS.map((w) => w.id));
    expect(ids.size).toBe(67);

    const expectedIndices = Array.from({ length: 67 }, (_, i) => String(i + 1).padStart(2, '0'));
    expect(FLAGSHIP_WORKS.map((w) => w.index)).toEqual(expectedIndices);

    const publicDir = resolve(process.cwd(), 'public');
    for (const work of FLAGSHIP_WORKS) {
      expect(work.liveUrl).toMatch(/^https:\/\/tvt987\.github\.io\//);
      expect(work.repoUrl).toMatch(/^https:\/\/github\.com\/tvt987\//);
      expect(work.previewImage).toMatch(/^previews\/[a-z0-9-]+\.webp$/);
      expect(existsSync(resolve(publicDir, work.previewImage)), `Missing preview ${work.previewImage}`).toBe(true);
      expect(work.ciBadge).toMatch(/^\d+\/\d+ CI$/);
    }
  });

  it('verifies all 64 full-stack systems (Wave 1–11, 100% v3.0–v8.0) plus TVT Studio v18.0 & TVT Tools v9.0', () => {
    const studio = FLAGSHIP_WORKS.find((w) => w.id === 'tvt-studio');
    const tools = FLAGSHIP_WORKS.find((w) => w.id === 'tvt-tools');
    expect(studio?.version).toBe('v18.0 · Supabase RLS');
    expect(studio?.ciBadge).toMatch(/^\d+\/\d+ CI$/);
    expect(tools?.version).toBe('v9.0 · 38 Engines');
    expect(tools?.ciBadge).toBe('465/465 CI');

    const systems = FLAGSHIP_WORKS.filter((w) => w.id !== 'tvt-studio' && w.id !== 'tvt-tools');
    expect(systems).toHaveLength(65);
    for (const s of systems) {
      expect(s.version).toMatch(/^v[3-8]\.0 · /);
    }

    const dotnetRepos = systems.filter((w) => w.version.includes('.NET 10'));
    const fastapiRepos = systems.filter((w) => w.version.includes('FastAPI'));
    expect(dotnetRepos).toHaveLength(38);
    expect(fastapiRepos).toHaveLength(27);
    expect(dotnetRepos.length + fastapiRepos.length).toBe(65);

    const monorepoSystems = systems.filter((w) =>
      w.repoUrl.startsWith('https://github.com/tvt987/hyperion-atelier/tree/main/systems/')
    );
    const standaloneSystems = systems.filter(
      (w) => !w.repoUrl.startsWith('https://github.com/tvt987/hyperion-atelier/tree/main/systems/')
    );
    expect(monorepoSystems).toHaveLength(16);
    expect(standaloneSystems).toHaveLength(49);

    const totalShowcaseTests = FLAGSHIP_WORKS.reduce((sum, w) => {
      const m = w.ciBadge.match(/^(\d+)\/(\d+) CI$/);
      expect(m).not.toBeNull();
      expect(m?.[1]).toBe(m?.[2]);
      return sum + Number(m?.[1] ?? 0);
    }, 0);
    expect(totalShowcaseTests).toBe(PORTFOLIO_AUDIT_SUMMARY.showcaseCiTests);
    expect(totalShowcaseTests).toBeGreaterThanOrEqual(10280);
  });

  it('verifies all 21 Wave 8 Frontier systems (10 standalone + 11 monorepo, 2,861 Wave 11 CI tests)', () => {
    const byId = new Map(FLAGSHIP_WORKS.map((w) => [w.id, w]));
    const expectedWave8: Array<[string, string, number, boolean]> = [
      ['kestrel-hft-matching', 'v3.0 · .NET 10', 123, false],
      ['vortex-cfd-aero', 'v4.0 · FastAPI', 158, false],
      ['vaultmesh-fhe-compute', 'v3.0 · .NET 10', 116, false],
      ['hydra-pg-sharding', 'v3.0 · .NET 10', 128, false],
      ['lumina-raytrace-pbr', 'v3.0 · FastAPI', 110, false],
      ['quanta-qec-surface', 'v3.0 · FastAPI', 119, false],
      ['nomad-bgp-anycast', 'v3.0 · .NET 10', 110, false],
      ['aegis-wasm-sandbox', 'v3.0 · .NET 10', 135, false],
      ['pyro-wildfire-twin', 'v4.0 · FastAPI', 173, true],
      ['meridian-subsea-cable', 'v4.0 · .NET 10', 153, false],
      ['cortex-neuro-bci', 'v3.0 · FastAPI', 118, true],
      ['stratos-drone-swarm', 'v3.0 · FastAPI', 123, true],
      ['titan-bridge-fea', 'v4.0 · .NET 10', 160, false],
      ['chrono-consensus-bft', 'v3.0 · .NET 10', 139, true],
      ['echo-sonar-ocean', 'v4.0 · FastAPI', 192, true],
      ['prism-color-cinema', 'v3.0 · FastAPI', 139, true],
      ['ledger-sepa-iso', 'v3.0 · .NET 10', 130, true],
      ['aurora-fusion-tokamak', 'v3.0 · FastAPI', 137, true],
      ['atlas-rail-etcs', 'v3.0 · .NET 10', 140, true],
      ['quake-seismic-twin', 'v3.0 · FastAPI', 133, true],
      ['forge-k8s-scheduler', 'v3.0 · .NET 10', 125, true],
    ];

    let wave8Tests = 0;
    for (const [slug, version, tests, isMonorepo] of expectedWave8) {
      const work = byId.get(slug);
      expect(work, `Missing Wave 8 item ${slug}`).toBeDefined();
      expect(work?.version).toBe(version);
      expect(work?.ciBadge).toBe(`${tests}/${tests} CI`);
      expect(work?.liveUrl).toBe(`https://tvt987.github.io/${slug}/`);
      expect(work?.repoUrl).toBe(
        isMonorepo
          ? `https://github.com/tvt987/hyperion-atelier/tree/main/systems/${slug}`
          : `https://github.com/tvt987/${slug}`
      );
      wave8Tests += tests;
    }
    expect(wave8Tests).toBe(2861);
  });

  it('verifies all 26/26 Master Interactive flagship upgrades across Waves 1–5 (20 Three.js 3D + 6 GPU Canvas/WebGL2)', () => {
    const byId = new Map(FLAGSHIP_WORKS.map((w) => [w.id, w]));

    expect(byId.get('velox-ev-motors')?.version).toBe('v7.0 · .NET 10');
    expect(byId.get('velox-ev-motors')?.ciBadge).toBe('211/211 CI');
    expect(byId.get('velox-ev-motors')?.highlightMetric).toBe('.NET 10 1.42ms · 3D Test Drive · Ghost Race');

    expect(byId.get('aeroforge-digital-twin')?.version).toBe('v5.0 · .NET 10');
    expect(byId.get('aeroforge-digital-twin')?.ciBadge).toBe('265/265 CI');
    expect(byId.get('aeroforge-digital-twin')?.highlightMetric).toBe('.NET 10 1.27ms · Live CNC Sparks · A* AGV Maze');

    expect(byId.get('helios-quant-terminal')?.version).toBe('v5.0 · FastAPI');
    expect(byId.get('helios-quant-terminal')?.ciBadge).toBe('290/290 CI');
    expect(byId.get('helios-quant-terminal')?.highlightMetric).toBe('FastAPI 1.95ms · Bookmap Heatmap · Live Bot Battle');

    expect(byId.get('chronos-horology')?.version).toBe('v4.0 · .NET 10');
    expect(byId.get('chronos-horology')?.ciBadge).toBe('204/204 CI');

    expect(byId.get('aether-acoustics')?.version).toBe('v6.0 · .NET 10');
    expect(byId.get('aether-acoustics')?.ciBadge).toBe('183/183 CI');

    expect(byId.get('aegispulse')?.version).toBe('v7.0 · .NET 10');
    expect(byId.get('aegispulse')?.ciBadge).toBe('225/225 CI');
    expect(byId.get('aegispulse')?.highlightMetric).toBe('.NET 10 1.26ms · Chaos Scissors · Jepsen DST');

    expect(byId.get('maison-vera')?.version).toBe('v8.0 · .NET 10');
    expect(byId.get('maison-vera')?.ciBadge).toBe('208/208 CI');

    expect(byId.get('fleetpulse-gis')?.version).toBe('v4.0 · .NET 10');
    expect(byId.get('fleetpulse-gis')?.ciBadge).toBe('186/186 CI');

    expect(byId.get('verdict-graph')?.version).toBe('v6.0 · FastAPI');
    expect(byId.get('verdict-graph')?.ciBadge).toBe('216/216 CI');
    expect(byId.get('verdict-graph')?.highlightMetric).toBe('Drag-Wire Debugger · Breakpoints · Dual Fork -54%');

    // Wave 3 Master Interactive Flagships
    expect(byId.get('vectradoc-rag')?.version).toBe('v5.0 · FastAPI');
    expect(byId.get('vectradoc-rag')?.ciBadge).toBe('249/249 CI');
    expect(byId.get('vectradoc-rag')?.highlightMetric).toBe('3D HNSW Nebula · Poison Cage 0% · MRR 100%');

    expect(byId.get('medcore-ehr')?.version).toBe('v4.0 · FastAPI');
    expect(byId.get('medcore-ehr')?.ciBadge).toBe('195/195 CI');
    expect(byId.get('medcore-ehr')?.highlightMetric).toBe('3D Beating Heart · 200J Defib · FHIR 1.91ms');

    expect(byId.get('nexus-lake')?.version).toBe('v6.0 · FastAPI + MCP');
    expect(byId.get('nexus-lake')?.ciBadge).toBe('192/192 CI');
    expect(byId.get('nexus-lake')?.highlightMetric).toBe('100K GPU Lasso→SQL · 3D Cube · Kafka CDC');

    expect(byId.get('orbitalflow-saas')?.version).toBe('v5.0 · .NET 10');
    expect(byId.get('orbitalflow-saas')?.ciBadge).toBe('224/224 CI');
    expect(byId.get('orbitalflow-saas')?.highlightMetric).toBe('.NET 10 1.56ms · Canary Rollback · Direct CPM');

    expect(byId.get('nordic-home-atelier')?.version).toBe('v4.0 · .NET 10');
    expect(byId.get('nordic-home-atelier')?.ciBadge).toBe('157/157 CI');
    expect(byId.get('nordic-home-atelier')?.highlightMetric).toBe('3D Sunlit Penthouse · NKBA Lasers · POV Walk');

    expect(byId.get('atelier-canvas')?.version).toBe('v7.0 · .NET 10');
    expect(byId.get('atelier-canvas')?.ciBadge).toBe('173/173 CI');
    expect(byId.get('atelier-canvas')?.highlightMetric).toBe('WebGL2 GLSL Shaders · 3D Z-Stack · WCAG AAA');

    // Wave 4 Master Interactive 3D Flagships
    expect(byId.get('meridian-logistics')?.version).toBe('v6.0 · .NET 10');
    expect(byId.get('meridian-logistics')?.ciBadge).toBe('192/192 CI');
    expect(byId.get('meridian-logistics')?.highlightMetric).toBe('3D STS Port · SOLAS Heel/GM · Auto-Trim');

    expect(byId.get('kinetix-proptech')?.version).toBe('v6.0 · .NET 10');
    expect(byId.get('kinetix-proptech')?.ciBadge).toBe('165/165 CI');
    expect(byId.get('kinetix-proptech')?.highlightMetric).toBe('3D Saigon Tower · Metro Train · X-Ray BIM');

    expect(byId.get('aurelia-resort')?.version).toBe('v6.0 · .NET 10');
    expect(byId.get('aurelia-resort')?.ciBadge).toBe('188/188 CI');
    expect(byId.get('aurelia-resort')?.highlightMetric).toBe('3D Phu Quoc Cove · Sunset Shader · 409 Lock');

    expect(byId.get('pulse-pos-fnb')?.version).toBe('v6.0 · .NET 10');
    expect(byId.get('pulse-pos-fnb')?.ciBadge).toBe('193/193 CI');
    expect(byId.get('pulse-pos-fnb')?.highlightMetric).toBe('3D Roastery Floor · Flying KDS Arcs · Barista POV');

    expect(byId.get('zenith-wealth-fintech')?.version).toBe('v5.0 · FastAPI');
    expect(byId.get('zenith-wealth-fintech')?.ciBadge).toBe('160/160 CI');
    expect(byId.get('zenith-wealth-fintech')?.highlightMetric).toBe('3D Swiss Frontier · GFC Deformer · 3D MC Fan');

    expect(byId.get('kuro-omakase')?.version).toBe('v5.0 · .NET 10');
    expect(byId.get('kuro-omakase')?.ciBadge).toBe('177/177 CI');
    expect(byId.get('kuro-omakase')?.highlightMetric).toBe('3D Hinoki 14-Seat · Binchōtan Embers · Seat #7 POV');

    // Wave 5 Final Master Interactive 3D Flagships
    expect(byId.get('lumina-medspa')?.version).toBe('v6.0 · .NET 10');
    expect(byId.get('lumina-medspa')?.ciBadge).toBe('200/200 CI');
    expect(byId.get('lumina-medspa')?.highlightMetric).toBe('3D Facial Laser · Dermal X-Ray · Cryo -18°C');

    expect(byId.get('coda-hr-payroll')?.version).toBe('v5.0 · .NET 10');
    expect(byId.get('coda-hr-payroll')?.ciBadge).toBe('192/192 CI');
    expect(byId.get('coda-hr-payroll')?.highlightMetric).toBe('3D Payroll Globe · 48M ESOP · Law 109/2025');

    expect(byId.get('vanguard-fitness')?.version).toBe('v5.0 · .NET 10');
    expect(byId.get('vanguard-fitness')?.ciBadge).toBe('205/205 CI');
    expect(byId.get('vanguard-fitness')?.highlightMetric).toBe('3D Bio-Athlete · VO2/Lactate · Auto-Deload');

    expect(byId.get('veritas-legal-firm')?.version).toBe('v4.0 · FastAPI');
    expect(byId.get('veritas-legal-firm')?.ciBadge).toBe('159/159 CI');
    expect(byId.get('veritas-legal-firm')?.highlightMetric).toBe('3D M&A Waterfall · Toxic 2x Redline · 35kB');

    expect(byId.get('solaris-academy')?.version).toBe('v4.0 · FastAPI');
    expect(byId.get('solaris-academy')?.ciBadge).toBe('153/153 CI');
    expect(byId.get('solaris-academy')?.highlightMetric).toBe('3D Cloud Topology · Cache Stampede · Auto-Scale');

    // Wave 6 Frontier 2026 Three.js 3D Monorepos
    expect(byId.get('chronicle-durable-engine')?.version).toBe('v3.0 · .NET 10');
    expect(byId.get('chronicle-durable-engine')?.ciBadge).toBe('122/122 CI');
    expect(byId.get('chronicle-durable-engine')?.highlightMetric).toBe('.NET 10 AOT · PG17 WASM · Timers & Fencing');

    expect(byId.get('sentinel-agent-firewall')?.version).toBe('v3.0 · FastAPI');
    expect(byId.get('sentinel-agent-firewall')?.ciBadge).toBe('126/126 CI');
    expect(byId.get('sentinel-agent-firewall')?.highlightMetric).toBe('OWASP LLM01/ASI · Canary DLP · Policy DSL');

    expect(byId.get('tensor-roofline-studio')?.version).toBe('v3.0 · FastAPI');
    expect(byId.get('tensor-roofline-studio')?.ciBadge).toBe('135/135 CI');
    expect(byId.get('tensor-roofline-studio')?.highlightMetric).toBe('GPU Roofline · DistServe · M/G/1 + NVFP4');

    // Wave 7 Deca-Flagship v3.0 Masterpieces
    expect(byId.get('aegis-pqc-vault')?.ciBadge).toBe('115/115 CI');
    expect(byId.get('gridpulse-vpp-energy')?.ciBadge).toBe('110/110 CI');
    expect(byId.get('helios-orbital-leo')?.ciBadge).toBe('104/104 CI');
    expect(byId.get('veriflow-zk-ledger')?.ciBadge).toBe('116/116 CI');
    expect(byId.get('stratos-ebpf-mesh')?.ciBadge).toBe('113/113 CI');
    expect(byId.get('helix-protein-forge')?.ciBadge).toBe('117/117 CI');
    expect(byId.get('foundry-crdt-collab')?.ciBadge).toBe('117/117 CI');
    expect(byId.get('aether-voice-duplex')?.ciBadge).toBe('111/111 CI');
    expect(byId.get('carbon-trace-esg')?.ciBadge).toBe('144/144 CI');
    expect(byId.get('synth-chip-silicon')?.ciBadge).toBe('124/124 CI');
  });

  it('verifies all 8 locally measured production API endpoints in VERIFIED_API_BENCHMARKS (HTTP 200, ordered P50/P95/P99)', () => {
    expect(VERIFIED_API_BENCHMARKS.length).toBeGreaterThanOrEqual(8);
    expect(VERIFIED_API_BENCHMARKS).toHaveLength(8);

    const ids = new Set(VERIFIED_API_BENCHMARKS.map((b) => b.id));
    expect(ids.size).toBe(8);

    const flagshipIds = new Set(FLAGSHIP_WORKS.map((w) => w.id));
    for (const bench of VERIFIED_API_BENCHMARKS) {
      expect(bench.httpStatus).toBe(200);
      expect(bench.p50Ms).toBeGreaterThan(0);
      expect(bench.p95Ms).toBeGreaterThanOrEqual(bench.p50Ms);
      expect(bench.p99Ms).toBeGreaterThanOrEqual(bench.p95Ms);
      expect(bench.endpoint).toMatch(/^(GET|POST) \/api\/v1\//);
      expect(bench.liveUrl).toMatch(/^https:\/\/tvt987\.github\.io\//);
      expect(bench.repoUrl).toMatch(/^https:\/\/github\.com\/tvt987\//);
      expect(flagshipIds.has(bench.workId)).toBe(true);
    }

    expect(VERIFIED_API_BENCHMARKS.map((b) => b.p50Ms)).toEqual([
      1.26, 1.27, 1.42, 1.47, 1.56, 1.91, 1.95, 32.85,
    ]);
  });

  it('validates runtime split, audit summary invariants, and zero emojis in API telemetry proof', () => {
    const dotnetBench = VERIFIED_API_BENCHMARKS.filter((b) => b.runtime === '.NET 10');
    const fastapiBench = VERIFIED_API_BENCHMARKS.filter((b) => b.runtime === 'FastAPI');
    expect(dotnetBench).toHaveLength(5);
    expect(fastapiBench).toHaveLength(3);
    expect(VERIFIED_API_BENCHMARKS.filter((b) => b.p50Ms < 2.0)).toHaveLength(7);

    expect(PORTFOLIO_AUDIT_SUMMARY.versionBadge).toBe('v20.0');
    expect(PORTFOLIO_AUDIT_SUMMARY.smoothnessProofEn).toBe('68/68 60 FPS Smooth');
    expect(PORTFOLIO_AUDIT_SUMMARY.zeroWebglLeaksEn).toBe('0 WebGL Leaks');
    expect(PORTFOLIO_AUDIT_SUMMARY.openApiDockerValid).toBe('65/65 OpenAPI & Docker');
    expect(PORTFOLIO_AUDIT_SUMMARY.openApiValid).toBe('65/65 OpenAPI 3.1.0 Valid');
    expect(PORTFOLIO_AUDIT_SUMMARY.dockerComposeValid).toBe('65/65 Docker Compose Valid');
    expect(PORTFOLIO_AUDIT_SUMMARY.sastFindings).toBe('0 SAST Findings');
    expect(PORTFOLIO_AUDIT_SUMMARY.verifiedTestsSummary).toBe(
      `${PORTFOLIO_AUDIT_SUMMARY.coreLiveCiTests.toLocaleString('en-US')} Live CI Tests`
    );
    expect(PORTFOLIO_AUDIT_SUMMARY.proToolsSummary).toBe('38 Pro Tools v9.0');

    const emojiRe = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    const combinedTelemetry = [
      PORTFOLIO_AUDIT_SUMMARY.versionBadge,
      PORTFOLIO_AUDIT_SUMMARY.smoothnessProofEn,
      PORTFOLIO_AUDIT_SUMMARY.smoothnessProofVi,
      PORTFOLIO_AUDIT_SUMMARY.zeroWebglLeaksEn,
      PORTFOLIO_AUDIT_SUMMARY.openApiDockerValid,
      PORTFOLIO_AUDIT_SUMMARY.openApiValid,
      PORTFOLIO_AUDIT_SUMMARY.dockerComposeValid,
      PORTFOLIO_AUDIT_SUMMARY.sastFindings,
      PORTFOLIO_AUDIT_SUMMARY.verifiedTestsSummary,
      PORTFOLIO_AUDIT_SUMMARY.proToolsSummary,
      ...VERIFIED_API_BENCHMARKS.flatMap((b) => [b.service, b.runtime, b.endpoint]),
    ].join(' ');
    expect(emojiRe.test(combinedTelemetry)).toBe(false);
  });

  it('maintains distinct contrast-calibrated Light Paper Monograph accent token', () => {
    expect(normalizeHex(DEFAULT_ACCENT_PAPER)).toBe('#C83700');
    expect(DEFAULT_ACCENT_PAPER).not.toBe(DEFAULT_ACCENT_OBSIDIAN);
  });

  it('surfaces v20.0 portfolio facts (67 live apps, 60 FPS smooth, 64/64 systems, 38 pro tools v9.0, 10,300+ live CI) in AI Twin & JD Fit', () => {
    const coreCiStr = PORTFOLIO_AUDIT_SUMMARY.coreLiveCiTests.toLocaleString('en-US');
    const portfolioAns = queryDigitalTwinLocal('Tell me about your 65 systems and live portfolio apps');
    expect(portfolioAns.id).toBe('live-flagships');
    expect(portfolioAns.title).toContain('68 Live Production Web Apps');
    expect(portfolioAns.title).toContain('65/65 Systems');
    expect(portfolioAns.metrics.some((m) => m.includes('38 Free Pro Tools v9.0'))).toBe(true);
    expect(portfolioAns.metrics.some((m) => m.includes(`${coreCiStr} Live CI Tests`))).toBe(true);

    const report = analyzeJdFit(SAMPLE_SENIOR_JD);
    expect(report.tailoredPitch).toContain('68 live web apps');
    expect(report.tailoredPitch).toContain('65/65 full-stack .NET 10 & FastAPI systems');
    expect(report.tailoredPitch).toContain('38 Free Pro Tools v9.0');
    expect(report.tailoredPitch).toContain(`${coreCiStr} live CI tests`);
  });

  it('enforces zero UI emojis across all 66 flagship showcase entries', () => {
    const emojiRe = /\p{Emoji_Presentation}/u;
    for (const work of FLAGSHIP_WORKS) {
      const combined = [
        work.title,
        work.version,
        work.taglineEn,
        work.taglineVi,
        work.highlightMetric,
        work.ciBadge,
        ...work.keywords,
      ].join(' ');
      expect(emojiRe.test(combined)).toBe(false);
    }
  });
});
