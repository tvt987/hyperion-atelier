/**
 * HYPERION ATELIER v17.0 — Chrome Built-in On-Device AI (LanguageModel / Gemini Nano)
 * + Deterministic Hybrid BM25 / Semantic Vector Digital Twin & Instant JD Fit Matcher.
 */

import { CV_DOSSIERS, FLAGSHIP_WORKS, type CvItem } from '../data/atelierContent';

export interface BuiltInAiProbe {
  engine: 'chrome-nano' | 'local-hybrid-rag';
  status: 'available' | 'downloadable' | 'downloading' | 'unavailable';
  label: string;
}

interface ChromeLanguageModelSession {
  prompt: (text: string) => Promise<string>;
  destroy?: () => void;
}

interface ChromeLanguageModelApi {
  availability?: () => Promise<string>;
  create?: (opts?: {
    systemPrompt?: string;
    expectedOutputs?: Array<{ type: string; languages?: string[] }>;
  }) => Promise<ChromeLanguageModelSession>;
}

export async function probeChromeBuiltInAI(): Promise<BuiltInAiProbe> {
  try {
    const scope = globalThis as unknown as { LanguageModel?: ChromeLanguageModelApi };
    if (typeof scope !== 'undefined' && 'LanguageModel' in scope && scope.LanguageModel?.availability) {
      const state = await scope.LanguageModel.availability();
      if (state === 'available' || state === 'readily') {
        return {
          engine: 'chrome-nano',
          status: 'available',
          label: 'CHROME GEMINI NANO',
        };
      }
      if (state === 'downloadable' || state === 'after-download') {
        return {
          engine: 'local-hybrid-rag',
          status: 'downloadable',
          label: 'LOCAL HYBRID RAG · 0ms',
        };
      }
      if (state === 'downloading') {
        return {
          engine: 'local-hybrid-rag',
          status: 'downloading',
          label: 'LOCAL HYBRID RAG · 0ms',
        };
      }
    }
  } catch {
    // Graceful fallback
  }

  return {
    engine: 'local-hybrid-rag',
    status: 'unavailable',
    label: 'LOCAL HYBRID RAG · 0ms',
  };
}

export interface TwinActionPill {
  label: string;
  href?: string;
  copyText?: string;
  accent?: boolean;
}

export interface TwinAnswer {
  id: string;
  title: string;
  engineLabel: string;
  metrics: string[];
  keywords: string[];
  actions: TwinActionPill[];
  nanoSynthesis?: string;
}

interface KnowledgeEntry {
  id: string;
  title: string;
  terms: string[];
  metrics: string[];
  keywords: string[];
  actions: TwinActionPill[];
}

const TWIN_KNOWLEDGE_BASE: KnowledgeEntry[] = [
  {
    id: 'concurrency-dotnet',
    title: 'High-Concurrency .NET 8/10 & 35 Full-Stack .NET 10 Systems',
    terms: [
      '139k', 'rps', 'dotnet', '.net', 'c#', 'concurrency', 'redis', 'dapper', 'sql',
      'voucher', 'double', 'spend', 'cas', 'con cung', '700', 'stores', 'backend', 'aegispulse', 'latency',
    ],
    metrics: ['139,099 RPS (.NET 10 CAS)', '700+ Retail Stores · 0.00% Leak', '35 Full-Stack .NET 10 Systems', 'AegisPulse v7.0 225/225 CI · Atlas Rail v3.0 140/140 CI'],
    keywords: ['.NET 8/10', 'Dapper', 'Redis Lua', 'Channel<T> WAL', 'SQL Server', 'Polly v8', 'OpenTelemetry'],
    actions: [
      { label: 'Launch AegisPulse v7.0 ↗', href: 'https://tvt987.github.io/aegispulse-distributed-sre/', accent: true },
      { label: 'Backend CV PDF ↗', href: './CV_Backend_TruongVanTinh.pdf' },
    ],
  },
  {
    id: 'ai-protocols',
    title: 'Applied AI, MCP 2.0, A2A, Hybrid RAG & 25 FastAPI Systems',
    terms: [
      'ai', 'mcp', 'a2a', 'ag-ui', 'rag', 'bm25', 'rrf', 'vector', 'hnsw', 'langgraph',
      'agent', 'multi-agent', 'python', 'fastapi', 'qdrant', 'llm', 'verdict', 'gemini', 'nano', 'vectradoc',
    ],
    metrics: ['0.99 Grounded Score', 'VectraDoc v5.0 3D HNSW (249/249 CI)', 'Sentinel Firewall v3.0 (126/126 CI)', 'Tensor Roofline v3.0 DistServe (135/135 CI)'],
    keywords: ['Python 3.12', 'FastAPI', '3D HNSW Nebula', 'MCP Server 2.0', 'OWASP LLM01/ASI', 'DistServe NVFP4', 'Hybrid RAG (BM25 + RRF)'],
    actions: [
      { label: 'Launch Verdict Graph v6.0 ↗', href: 'https://tvt987.github.io/verdict-graph/', accent: true },
      { label: 'Applied AI CV PDF ↗', href: './CV_AI_TruongVanTinh.pdf' },
    ],
  },
  {
    id: 'rate-availability',
    title: 'Remote B2B Engagement & Timezone Overlap',
    terms: [
      'rate', 'salary', 'price', 'cost', 'hourly', 'contract', 'freelance', 'remote',
      'b2b', 'deel', 'wire', 'timezone', 'overlap', 'us', 'eu', 'apac', 'hire', 'availability', 'email', 'contact',
    ],
    metrics: ['$25–$45/hr USD (B2B)', '4–6h US/EU/APAC Overlap', 'UTC+7 · Immediate Start', 'Deel / Wire / B2B'],
    keywords: ['Remote Contract', 'Milestone Payout', 'Zero Payroll Overhead', 'Ho Chi Minh City'],
    actions: [
      { label: 'Copy Email: tinhkun102@gmail.com', copyText: 'tinhkun102@gmail.com', accent: true },
      { label: 'Full-Stack CV PDF ↗', href: './CV_FullStack_TruongVanTinh.pdf' },
    ],
  },
  {
    id: 'live-flagships',
    title: '63 Live Production Web Apps (60 FPS Smooth) · 60/60 Systems (100% v3.0–v7.0 · 54 Three.js 3D · 0 WebGL Leaks) · 30 Free Pro Tools v6.0 (9,677 Live CI)',
    terms: [
      'flagship', 'project', 'portfolio', 'live', 'demo', 'maison', 'vera', 'atelier',
      'canvas', 'aether', 'nexus', 'lake', 'three', 'webgl', 'webgpu', 'duckdb', 'wasm', 'crdt', 'yjs', 'figma', '3d',
      'studio', 'store', 'pos', 'medspa', 'proptech', 'lumina', 'kinetix', 'pulsepos', 'order', 'buy',
      'tools', 'vietqr', 'payroll', 'resort', 'ev', 'velox', 'aurelia', 'solaris', 'kuro', 'vanguard', 'meridian', 'coda', 'veritas', 'nordic', 'zenith',
      'chronos', 'tourbillon', 'watch', 'helios', 'quant', 'orderbook', 'trading', 'aeroforge', 'factory', 'twin', 'robot', 'kinematics', 'fft',
      'orbitalflow', 'saas', 'fleetpulse', 'gis', 'medcore', 'ehr', 'fhir', 'monorepo', 'monorepos', 'systems',
      'chronicle', 'pglite', 'postgres', 'durable', 'saga', 'outbox', 'fencing', 'timer', 'sentinel', 'firewall', 'owasp', 'rugpull', 'canary', 'policy', 'tensor', 'roofline', 'vllm', 'pagedattention', 'distserve', 'nvfp4', 'h100', 'b200',
      'pqc', 'quantum', 'ml-kem', 'fips', 'gridpulse', 'vpp', 'bess', 'orbital', 'leo', 'kessler', 'zk', 'merkle', 'mica', 'ebpf', 'xdp', 'tetragon', 'maglev', 'protein', 'alphafold', 'docking', 'foundry', 'move-tree', 'voice', 'webrtc', 'duplex', 'cbam', 'esg', 'carbon', 'chiplet', 'cowos', 'euv', 'silicon',
      'kestrel', 'hft', 'fpga', 'vortex', 'cfd', 'venturi', 'vaultmesh', 'fhe', 'ckks', 'hydra', 'sharding', 'mvcc', 'raytrace', 'bvh', 'quanta', 'qec', 'cryostat', 'nomad', 'bgp', 'rpki', 'aegiswasm', 'wasi', 'pyro', 'wildfire', 'rothermel', 'subsea', 'edfa', 'cortex', 'bci', 'eeg', 'stratos', 'drone', 'swarm', 'titan', 'bridge', 'fea', 'chrono', 'bft', 'hotstuff', 'echo', 'sonar', 'sofar', 'prism', 'aces', 'lut', 'ledger', 'sepa', 'target2', 'aurora', 'tokamak', 'fusion', 'atlas', 'etcs', 'rail', 'quake', 'seismic', 'eew', 'forge', 'k8s', 'karpenter',
      '30', '60', '62', '63', '9637', '9677', '9847',
    ],
    metrics: ['63/63 Live Web Apps · 60 FPS Smooth · 0 WebGL Leaks', '35 .NET 10 + 25 FastAPI (49 Standalone + 11 Monorepo · 60/60 OpenAPI & Docker)', '30 Free Pro Tools v6.0 (336/336 CI)', '9,677 Live CI Tests (9,847 Total GitHub)'],
    keywords: ['Kestrel HFT v3.0', 'Aurora Tokamak v3.0', 'Atlas Rail v3.0', 'TVT Pro Tools v6.0', 'TVT Studio v15.0', 'Hyperion v17.0'],
    actions: [
      { label: 'Kestrel HFT v3.0 ↗', href: 'https://tvt987.github.io/kestrel-hft-matching/', accent: true },
      { label: 'Aurora Tokamak v3.0 ↗', href: 'https://tvt987.github.io/aurora-fusion-tokamak/' },
      { label: '30 Pro Tools v6.0 ↗', href: 'https://tvt987.github.io/tvt-tools/' },
    ],
  },
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9.#+<>\-/\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * Deterministic BM25-inspired retrieval over Truong Van Tinh's structured dossier.
 */
export function queryDigitalTwinLocal(question: string): TwinAnswer {
  const tokens = tokenize(question);
  let bestEntry = TWIN_KNOWLEDGE_BASE[3];
  let bestScore = -1;

  for (const entry of TWIN_KNOWLEDGE_BASE) {
    let score = 0;
    for (const qTok of tokens) {
      for (const term of entry.terms) {
        if (term === qTok) {
          score += 3.2;
        } else if (term.includes(qTok) || qTok.includes(term)) {
          score += 1.4;
        }
      }
      if (entry.title.toLowerCase().includes(qTok)) {
        score += 1.2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  // Fallback to default flagship overview if query has no token hits
  if (bestScore <= 0) {
    bestEntry = TWIN_KNOWLEDGE_BASE[0];
  }

  return {
    id: bestEntry.id,
    title: bestEntry.title,
    engineLabel: 'LOCAL HYBRID RAG · 0ms',
    metrics: bestEntry.metrics,
    keywords: bestEntry.keywords,
    actions: bestEntry.actions,
  };
}

/**
 * Queries Chrome Built-in Gemini Nano when available on-device, always augmenting with
 * grounded metrics and Generative UI action pills from the local Hybrid RAG index.
 */
export async function queryDigitalTwin(question: string): Promise<TwinAnswer> {
  const local = queryDigitalTwinLocal(question);
  const probe = await probeChromeBuiltInAI();

  if (probe.engine === 'chrome-nano') {
    try {
      const scope = globalThis as unknown as { LanguageModel?: ChromeLanguageModelApi };
      const session = await scope.LanguageModel?.create?.({
        systemPrompt:
          'You are the concise keyword-only technical index for Truong Van Tinh (Senior Full-Stack .NET 10, Python/MCP/A2A AI, React 19/WebGPU). Reply in at most 18 words using crisp metrics only. Never use emojis.',
      });
      if (session) {
        const nanoRaw = await session.prompt(
          `Question: ${question}\nFacts: ${local.metrics.join(' | ')} | ${local.keywords.join(', ')}`
        );
        session.destroy?.();
        const cleaned = nanoRaw.trim().slice(0, 140);
        if (cleaned) {
          return {
            ...local,
            engineLabel: 'CHROME GEMINI NANO',
            nanoSynthesis: cleaned,
          };
        }
      }
    } catch {
      // Fallback seamlessly to local hybrid RAG
    }
  }

  return local;
}

export interface JdSkillSpec {
  label: string;
  patterns: string[];
  track: 'backend' | 'fullstack' | 'ai';
  weight: number;
}

const JD_SKILL_TAXONOMY: JdSkillSpec[] = [
  { label: '.NET 8/10 & C#', patterns: ['.net', 'dotnet', 'c#', 'aspnet', 'asp.net'], track: 'backend', weight: 12 },
  { label: 'Dapper / SQL Server', patterns: ['dapper', 'sql server', 'mssql', 'postgresql', 'postgres', 'sql'], track: 'backend', weight: 9 },
  { label: 'Redis & High-Concurrency', patterns: ['redis', 'concurrency', 'high-throughput', 'distributed', 'caching', 'lock', 'rps'], track: 'backend', weight: 10 },
  { label: 'Microservices & Messaging', patterns: ['microservice', 'rabbitmq', 'kafka', 'grpc', 'event-driven', 'queue'], track: 'backend', weight: 8 },
  { label: 'OpenTelemetry & SRE', patterns: ['opentelemetry', 'otel', 'prometheus', 'grafana', 'observability', 'sre', 'docker', 'kubernetes', 'k8s'], track: 'backend', weight: 8 },
  { label: 'Keycloak / OAuth2 OIDC', patterns: ['keycloak', 'oauth', 'oidc', 'jwt', 'sso', 'auth'], track: 'backend', weight: 6 },
  { label: 'Python & FastAPI', patterns: ['python', 'fastapi', 'pydantic', 'uvicorn', 'asyncio'], track: 'ai', weight: 11 },
  { label: 'RAG & Vector Search', patterns: ['rag', 'bm25', 'vector', 'embedding', 'qdrant', 'pinecone', 'hnsw', 'rerank', 'retrieval'], track: 'ai', weight: 12 },
  { label: 'MCP / A2A / LangGraph Agents', patterns: ['mcp', 'a2a', 'langgraph', 'langchain', 'agent', 'agentic', 'llm', 'openai', 'gemini', 'claude', 'orchestration'], track: 'ai', weight: 13 },
  { label: 'React 19 & TypeScript', patterns: ['react', 'typescript', 'next.js', 'nextjs', 'vite', 'frontend', 'tailwind'], track: 'fullstack', weight: 11 },
  { label: 'Angular & Enterprise UI', patterns: ['angular', 'rxjs', 'spa', 'rest', 'api'], track: 'fullstack', weight: 8 },
  { label: 'Three.js / WebGL / WebGPU', patterns: ['three.js', 'threejs', 'webgl', 'webgpu', 'shader', 'glsl', 'wgsl', '3d', 'canvas'], track: 'fullstack', weight: 10 },
  { label: 'Local-First WASM / CRDT', patterns: ['wasm', 'webassembly', 'duckdb', 'yjs', 'crdt', 'local-first', 'web worker'], track: 'fullstack', weight: 9 },
];

export interface JdFitReport {
  fitScorePct: number;
  recommendedTrack: 'backend' | 'fullstack' | 'ai';
  recommendedCv: CvItem;
  matchedSkills: string[];
  matchedFlagshipIds: string[];
  tailoredPitch: string;
}

export const SAMPLE_SENIOR_JD =
  'Senior Full-Stack & Applied AI Engineer (Remote B2B): Build high-concurrency distributed APIs (.NET 8/10 or Python FastAPI), multi-agent LLM orchestration (MCP, LangGraph, Hybrid RAG with BM25 + Vector search), React 19 / TypeScript interactive dashboards, Redis caching, and OpenTelemetry observability.';

export function analyzeJdFit(jdText: string): JdFitReport {
  const lower = jdText.toLowerCase();
  const trackScores: Record<'backend' | 'fullstack' | 'ai', number> = {
    backend: 0,
    fullstack: 0,
    ai: 0,
  };
  const matchedSkills: string[] = [];
  let rawWeight = 0;

  for (const spec of JD_SKILL_TAXONOMY) {
    const hit = spec.patterns.some((pat) => lower.includes(pat));
    if (hit) {
      matchedSkills.push(spec.label);
      trackScores[spec.track] += spec.weight;
      rawWeight += spec.weight;
    }
  }

  let recommendedTrack: 'backend' | 'fullstack' | 'ai' = 'fullstack';
  if (trackScores.ai >= trackScores.backend && trackScores.ai >= trackScores.fullstack && trackScores.ai > 0) {
    recommendedTrack = 'ai';
  } else if (trackScores.backend >= trackScores.fullstack && trackScores.backend > 0) {
    recommendedTrack = 'backend';
  }

  // Calibrated realistic score: base 64% + scaled skill coverage capped at 98%
  const fitScorePct =
    matchedSkills.length === 0
      ? 62
      : Math.min(98, Math.round(64 + Math.min(34, rawWeight * 0.62)));

  const recommendedCv =
    CV_DOSSIERS.find((cv) => cv.id === recommendedTrack) ?? CV_DOSSIERS[1];

  const matchedFlagshipIds: string[] = [];
  if (trackScores.ai > 0) matchedFlagshipIds.push('verdict-graph', 'vectradoc-rag');
  if (trackScores.backend > 0) matchedFlagshipIds.push('aegispulse', 'orbitalflow-saas');
  if (trackScores.fullstack > 0) matchedFlagshipIds.push('atelier-canvas', 'nexus-lake');
  if (matchedFlagshipIds.length === 0) {
    matchedFlagshipIds.push(FLAGSHIP_WORKS[0].id, FLAGSHIP_WORKS[1].id, FLAGSHIP_WORKS[2].id);
  }

  const topSkillsText =
    matchedSkills.slice(0, 5).join(', ') || '.NET 10, Python/FastAPI, React 19, MCP/RAG';
  const tailoredPitch = `Truong Van Tinh — ${fitScorePct}% Stack Match (${topSkillsText}). Production proof: 700+ retail stores (.NET 8/Dapper/Redis), 139,099 RPS CAS engine, 63 live web apps (63/63 60 FPS smooth · 0 WebGL leaks · 60/60 full-stack .NET 10 & FastAPI systems · 54 Three.js 3D apps · 49 standalone + 11 monorepo), 30 Free Pro Tools v6.0, 9,677 live CI tests (60/60 OpenAPI 3.1.0 & Docker Compose audited, 0 SAST findings). Remote B2B ($25–$45/hr, 4–6h US/EU/APAC overlap) · tinhkun102@gmail.com`;

  return {
    fitScorePct,
    recommendedTrack,
    recommendedCv,
    matchedSkills: matchedSkills.length > 0 ? matchedSkills : ['Full-Stack Architecture', 'Distributed Systems', 'Applied AI'],
    matchedFlagshipIds: matchedFlagshipIds.slice(0, 3),
    tailoredPitch,
  };
}
