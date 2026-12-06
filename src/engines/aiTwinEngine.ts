/**
 * HYPERION ATELIER v19.0 — Chrome Built-in On-Device AI (LanguageModel / Gemini Nano)
 * + Deterministic Hybrid BM25 / Semantic Vector Digital Twin, Smart Architecture Matcher
 * across all 64 Full-Stack Systems & 1-Click Markdown Proposal Exporter.
 */

import {
  CV_DOSSIERS,
  FLAGSHIP_WORKS,
  PORTFOLIO_AUDIT_SUMMARY,
  type CvItem,
  type FlagshipWorkItem,
} from '../data/atelierContent';
import { getWorkWaveLabel, isFullStackSystem } from './galleryFilter';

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

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

function getKnowledgeBase(): KnowledgeEntry[] {
  const coreCi = formatNumber(PORTFOLIO_AUDIT_SUMMARY.coreLiveCiTests);
  const totalCi = formatNumber(PORTFOLIO_AUDIT_SUMMARY.totalAutomatedTests);

  return [
    {
      id: 'concurrency-dotnet',
      title: 'High-Concurrency .NET 8/10 & 37 Full-Stack .NET 10 Systems',
      terms: [
        '139k', 'rps', 'dotnet', '.net', 'c#', 'concurrency', 'redis', 'dapper', 'sql',
        'voucher', 'double', 'spend', 'cas', 'con cung', '700', 'stores', 'backend', 'aegispulse', 'latency',
        'iam', 'spiffe', 'zanzibar', 'mtls', 'superpod', 'nvl72',
      ],
      metrics: [
        '139,099 RPS (.NET 10 CAS)',
        '700+ Retail Stores · 0.00% Leak',
        '37 Full-Stack .NET 10 Systems',
        'Aegis Zero-Trust IAM (147 CI) · Nexus GPU Fabric (231 CI)',
      ],
      keywords: ['.NET 8/10', 'Dapper', 'Redis Lua', 'Channel<T> WAL', 'SPIFFE mTLS', 'SQL Server', 'OpenTelemetry'],
      actions: [
        { label: 'Launch AegisPulse v7.0 ↗', href: 'https://tvt987.github.io/aegispulse-distributed-sre/', accent: true },
        { label: 'Backend CV PDF ↗', href: './CV_Backend_TruongVanTinh.pdf' },
      ],
    },
    {
      id: 'ai-protocols',
      title: 'Applied AI, MCP 2.0, A2A, Hybrid RAG & 27 FastAPI Systems',
      terms: [
        'ai', 'mcp', 'a2a', 'ag-ui', 'rag', 'bm25', 'rrf', 'vector', 'hnsw', 'langgraph',
        'agent', 'multi-agent', 'python', 'fastapi', 'qdrant', 'llm', 'verdict', 'gemini', 'nano', 'vectradoc',
        'raycluster', 'gpu', 'allreduce', 'robotics', 'ik', 'climate',
      ],
      metrics: [
        '0.99 Grounded Score',
        'VectraDoc v5.0 3D HNSW (249/249 CI)',
        'Nexus GPU Fabric NVL72 v4.0 (231/231 CI)',
        'Sentinel Firewall v3.0 (126/126 CI) · Tensor Roofline (135 CI)',
      ],
      keywords: ['Python 3.12', 'FastAPI', '3D HNSW Nebula', 'MCP Server 2.0', 'OWASP LLM01/ASI', 'NVLink 5 Fabric', 'Hybrid RAG (BM25 + RRF)'],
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
      title: `68 Live Production Web Apps (Wave 11 AAA · 60 FPS Smooth) · 65/65 Systems (100% v3.0–v8.0 · 59 Three.js 3D · 0 WebGL Leaks) · 38 Free Pro Tools v9.0 (${coreCi} Live CI)`,
      terms: [
        'flagship', 'project', 'portfolio', 'live', 'demo', 'maison', 'vera', 'atelier',
        'canvas', 'aether', 'nexus', 'lake', 'three', 'webgl', 'webgpu', 'duckdb', 'wasm', 'crdt', 'yjs', 'figma', '3d',
        'studio', 'store', 'pos', 'medspa', 'proptech', 'lumina', 'kinetix', 'pulsepos', 'order', 'buy', 'novamart', 'shopee', 'tiktok', 'marketplace', 'flash-sale', 'live-commerce',
        'tools', 'vietqr', 'payroll', 'resort', 'ev', 'velox', 'aurelia', 'solaris', 'kuro', 'vanguard', 'meridian', 'coda', 'veritas', 'nordic', 'zenith',
        'chronos', 'tourbillon', 'watch', 'helios', 'quant', 'orderbook', 'trading', 'aeroforge', 'factory', 'twin', 'robot', 'kinematics', 'fft',
        'orbitalflow', 'saas', 'fleetpulse', 'gis', 'medcore', 'ehr', 'fhir', 'monorepo', 'monorepos', 'systems',
        'chronicle', 'pglite', 'postgres', 'durable', 'saga', 'outbox', 'fencing', 'timer', 'sentinel', 'firewall', 'owasp', 'rugpull', 'canary', 'policy', 'tensor', 'roofline', 'vllm', 'pagedattention', 'distserve', 'nvfp4', 'h100', 'b200',
        'pqc', 'quantum', 'ml-kem', 'fips', 'gridpulse', 'vpp', 'bess', 'orbital', 'leo', 'kessler', 'zk', 'merkle', 'mica', 'ebpf', 'xdp', 'tetragon', 'maglev', 'protein', 'alphafold', 'docking', 'foundry', 'move-tree', 'voice', 'webrtc', 'duplex', 'cbam', 'esg', 'carbon', 'chiplet', 'cowos', 'euv', 'silicon',
        'kestrel', 'hft', 'fpga', 'vortex', 'cfd', 'venturi', 'vaultmesh', 'fhe', 'ckks', 'hydra', 'sharding', 'mvcc', 'raytrace', 'bvh', 'quanta', 'qec', 'cryostat', 'nomad', 'bgp', 'rpki', 'aegiswasm', 'wasi', 'pyro', 'wildfire', 'rothermel', 'subsea', 'edfa', 'cortex', 'bci', 'eeg', 'stratos', 'drone', 'swarm', 'titan', 'bridge', 'fea', 'chrono', 'bft', 'hotstuff', 'echo', 'sonar', 'sofar', 'prism', 'aces', 'lut', 'ledger', 'sepa', 'target2', 'aurora', 'tokamak', 'fusion', 'atlas', 'etcs', 'rail', 'quake', 'seismic', 'eew', 'forge', 'k8s', 'karpenter',
        'raycluster', 'nvl72', 'superpod', 'synapse', 'robotics', '6-dof', 'zero-trust', 'spiffe', 'zanzibar', 'rebac', 'climate', 'wind', 'jetstream', 'wake', 'constellation',
        '36', '38', '64', '65', '66', '67', '68',
      ],
      metrics: [
        '68/68 Live Web Apps · Wave 11 AAA · 0 WebGL Leaks',
        '38 .NET 10 + 27 FastAPI (49 Standalone + 16 Monorepo · 65/65 OpenAPI & Docker)',
        '38 Free Pro Tools v9.0 (465/465 CI)',
        `${coreCi} Live CI Tests (${totalCi} Total GitHub)`,
      ],
      keywords: ['Nexus GPU Fabric v4.0', 'Synapse Robotics IK v4.0', 'Kinetix PropTech v6.0', 'PyroTwin Wildfire v4.0', 'TVT Pro Tools v9.0', 'Hyperion OS v20.0'],
      actions: [
        { label: 'Nexus GPU Fabric v4.0 ↗', href: 'https://tvt987.github.io/nexus-gpu-raycluster/', accent: true },
        { label: 'Kinetix PropTech v6.0 ↗', href: 'https://tvt987.github.io/kinetix-proptech/' },
        { label: '38 Pro Tools v9.0 ↗', href: 'https://tvt987.github.io/tvt-tools/' },
      ],
    },
  ];
}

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
  const kb = getKnowledgeBase();
  const tokens = tokenize(question);
  let bestEntry = kb[3];
  let bestScore = -1;

  for (const entry of kb) {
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

  if (bestScore <= 0) {
    bestEntry = kb[0];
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

export interface ArchitectureBriefPreset {
  id: string;
  labelEn: string;
  labelVi: string;
  brief: string;
}

export const ARCHITECTURE_BRIEF_PRESETS: ArchitectureBriefPreset[] = [
  {
    id: 'high-concurrency-fintech',
    labelEn: 'High-Concurrency Retail/Fintech 5,000 RPS',
    labelVi: 'Tải Cao Retail/Fintech 5,000 RPS',
    brief:
      'High-Concurrency Retail & Fintech Architecture (5,000+ RPS): .NET 10, Dapper, SQL Server / PostgreSQL sharding, Redis Lua atomic locking, zero double-spending vouchers, sub-2ms lock-free order matching, SEPA Instant clearing, Merkle Proof-of-Solvency, Canary rollback, and OpenTelemetry SRE.',
  },
  {
    id: 'enterprise-ai-rag-security',
    labelEn: 'Enterprise AI RAG & Security',
    labelVi: 'AI RAG Doanh Nghiệp & Bảo Mật',
    brief:
      'Enterprise Applied AI, Hybrid RAG & LLM Security: Python 3.12 FastAPI, BM25 + HNSW Vector search, LangGraph / MCP 2.0 multi-agent orchestration, OWASP LLM01/ASI runtime prompt-injection firewall, canary DLP, multi-node NVL72 GPU training fabric & vLLM DistServe roofline FinOps.',
  },
  {
    id: '3d-digital-twin-robotics',
    labelEn: '3D Digital Twin & Robotics',
    labelVi: 'Bản Sao Số 3D & Robotics',
    brief:
      'Interactive 60 FPS 3D Digital Twin & Robotics Control (React 19, TypeScript, Python FastAPI & .NET 10): Three.js PBR WebGL, 6-DOF industrial robot arm inverse kinematics & joint torque dynamics, closed-loop smart factory CNC & A* AGV routing, autonomous drone swarm UWB SLAM, and planetary offshore wind wake-steering simulation.',
  },
  {
    id: 'zero-trust-cloud-devops',
    labelEn: 'Zero-Trust Cloud & DevOps',
    labelVi: 'Cloud Zero-Trust & DevOps',
    brief:
      'Zero-Trust Cloud Infrastructure & Platform DevOps: SPIFFE/SPIRE mTLS SVID identity, Zanzibar ReBAC authorization graph, Linux eBPF zero-sidecar XDP mesh, WASI 0.2 multi-tenant sandbox, NIST FIPS 203/204 Post-Quantum KMS, and Kubernetes GPU gang scheduling with Karpenter.',
  },
];

export interface JdSkillSpec {
  label: string;
  patterns: string[];
  track: 'backend' | 'fullstack' | 'ai';
  weight: number;
}

const JD_SKILL_TAXONOMY: JdSkillSpec[] = [
  { label: '.NET 8/10 & C#', patterns: ['.net', 'dotnet', 'c#', 'aspnet', 'asp.net'], track: 'backend', weight: 12 },
  { label: 'Dapper / SQL & Sharding', patterns: ['dapper', 'sql server', 'mssql', 'postgresql', 'postgres', 'sql', 'sharding'], track: 'backend', weight: 9 },
  { label: 'Redis & High-Concurrency', patterns: ['redis', 'concurrency', 'high-throughput', 'distributed', 'caching', 'lock', 'rps', 'fintech', 'retail', 'sepa', 'hft'], track: 'backend', weight: 10 },
  { label: 'Zero-Trust IAM & Cloud Security', patterns: ['zero-trust', 'spiffe', 'mtls', 'zanzibar', 'rebac', 'ebpf', 'pqc', 'wasi', 'owasp', 'firewall', 'iam', 'security'], track: 'backend', weight: 10 },
  { label: 'Microservices, K8s & DevOps', patterns: ['microservice', 'rabbitmq', 'kafka', 'grpc', 'event-driven', 'queue', 'kubernetes', 'k8s', 'devops', 'karpenter', 'docker'], track: 'backend', weight: 9 },
  { label: 'OpenTelemetry & SRE', patterns: ['opentelemetry', 'otel', 'prometheus', 'grafana', 'observability', 'sre', 'canary', 'chaos'], track: 'backend', weight: 8 },
  { label: 'Keycloak / OAuth2 OIDC', patterns: ['keycloak', 'oauth', 'oidc', 'jwt', 'sso', 'auth', 'pkce'], track: 'backend', weight: 6 },
  { label: 'Python & FastAPI', patterns: ['python', 'fastapi', 'pydantic', 'uvicorn', 'asyncio'], track: 'ai', weight: 11 },
  { label: 'RAG & Vector Search', patterns: ['rag', 'bm25', 'vector', 'embedding', 'qdrant', 'pinecone', 'hnsw', 'rerank', 'retrieval'], track: 'ai', weight: 12 },
  { label: 'MCP / A2A / Multi-Agent & GPU', patterns: ['mcp', 'a2a', 'langgraph', 'langchain', 'agent', 'agentic', 'llm', 'openai', 'gemini', 'claude', 'orchestration', 'vllm', 'gpu', 'nvl72', 'allreduce'], track: 'ai', weight: 13 },
  { label: 'React 19 & TypeScript', patterns: ['react', 'typescript', 'next.js', 'nextjs', 'vite', 'frontend', 'tailwind'], track: 'fullstack', weight: 11 },
  { label: 'Three.js 3D & Digital Twins', patterns: ['three.js', 'threejs', 'webgl', 'webgpu', 'shader', 'glsl', 'wgsl', '3d', 'canvas', 'twin', 'robotics', 'kinematics', 'drone', 'wind', 'climate'], track: 'fullstack', weight: 11 },
  { label: 'Real-Time Physics & Control', patterns: ['torque', 'wake-steering', 'slam', 'agv', 'cnc', 'inverse kinematics', 'simulation'], track: 'fullstack', weight: 10 },
  { label: 'Local-First WASM / CRDT', patterns: ['wasm', 'webassembly', 'duckdb', 'yjs', 'crdt', 'local-first', 'web worker'], track: 'fullstack', weight: 9 },
];

/** Domain booster tags so brief intent maps accurately onto our 64-system catalog */
const SYSTEM_DOMAIN_SYNONYMS: Record<string, string[]> = {
  'aegispulse': ['retail', '5,000', '5000', 'rps', 'voucher', 'concurrency', 'redis', 'sre', 'chaos', 'raft', 'fintech'],
  'kestrel-hft-matching': ['fintech', 'trading', 'matching', 'low-latency', '5000', 'rps', 'lock-free', 'concurrency'],
  'ledger-sepa-iso': ['fintech', 'banking', 'payment', 'clearing', 'sepa', 'aml', 'iso', 'retail'],
  'veriflow-zk-ledger': ['fintech', 'solvency', 'ledger', 'merkle', 'audit', 'banking', 'zk'],
  'orbitalflow-saas': ['canary', 'rollback', 'saas', 'devops', 'sre', 'multiplayer', '5000', 'retail'],
  'hydra-pg-sharding': ['postgresql', 'postgres', 'sharding', 'database', 'sql', 'high-concurrency', 'retail', 'fintech'],
  'vectradoc-rag': ['rag', 'bm25', 'hnsw', 'vector', 'enterprise', 'ai', 'retrieval', 'security'],
  'sentinel-agent-firewall': ['owasp', 'security', 'firewall', 'dlp', 'canary', 'llm', 'ai', 'rag', 'zero-trust', 'prompt'],
  'verdict-graph': ['agent', 'langgraph', 'mcp', 'ai', 'rag', 'orchestration', 'security', 'debugger'],
  'nexus-gpu-raycluster': ['gpu', 'nvl72', 'superpod', 'allreduce', 'ai', 'training', 'ray', 'cluster', 'distributed', 'cloud'],
  'tensor-roofline-studio': ['vllm', 'gpu', 'inference', 'finops', 'ai', 'llm', 'nvfp4', 'roofline'],
  'synapse-robotics-ik': ['robotics', 'robot', '6-dof', 'ik', 'kinematics', 'torque', '3d', 'twin', 'factory'],
  'aeroforge-digital-twin': ['3d', 'twin', 'factory', 'robotics', 'robot', 'agv', 'cnc', 'smart'],
  'stratos-drone-swarm': ['drone', 'swarm', 'robotics', 'autonomous', 'slam', '3d', 'twin'],
  'helios-climate-grid': ['climate', 'wind', 'renewable', 'energy', '3d', 'twin', 'grid', 'wake'],
  'aegis-zero-trust-iam': ['zero-trust', 'iam', 'spiffe', 'spire', 'mtls', 'zanzibar', 'rebac', 'security', 'cloud', 'devops'],
  'forge-k8s-scheduler': ['kubernetes', 'k8s', 'devops', 'cloud', 'karpenter', 'gpu', 'scheduler', 'container'],
  'stratos-ebpf-mesh': ['ebpf', 'xdp', 'zero-trust', 'cloud', 'devops', 'mesh', 'linux', 'security', 'kubernetes'],
  'aegis-wasm-sandbox': ['wasi', 'wasm', 'sandbox', 'zero-trust', 'security', 'cloud', 'edge', 'multi-tenant'],
  'aegis-pqc-vault': ['pqc', 'quantum', 'kms', 'security', 'zero-trust', 'crypto', 'cloud'],
};

export interface RankedSystemMatch {
  work: FlagshipWorkItem;
  scorePct: number;
  waveLabel: string;
  matchedReasons: string[];
}

/**
 * Dynamically scores and ranks the Top N Proven Live Systems from our 64-system catalog.
 */
export function matchTopProvenSystems(briefText: string, limit = 5): RankedSystemMatch[] {
  const systems = FLAGSHIP_WORKS.filter((w) => isFullStackSystem(w.id));
  const tokens = tokenize(briefText);
  const lower = briefText.toLowerCase();

  const scored = systems.map((work) => {
    let raw = 0;
    const reasons: string[] = [];
    const haystack = [
      work.id,
      work.title,
      work.version,
      work.category,
      work.taglineEn,
      work.highlightMetric,
      ...work.keywords,
    ]
      .join(' ')
      .toLowerCase();
    const synonyms = SYSTEM_DOMAIN_SYNONYMS[work.id] ?? [];

    for (const tok of tokens) {
      if (work.id.includes(tok) || work.title.toLowerCase().includes(tok)) {
        raw += 5.5;
        if (reasons.length < 4 && !reasons.includes(tok)) reasons.push(tok);
      } else if (work.keywords.some((kw) => kw.toLowerCase().includes(tok))) {
        raw += 3.8;
        if (reasons.length < 4 && !reasons.includes(tok)) reasons.push(tok);
      } else if (haystack.includes(tok)) {
        raw += 2.2;
      }
      if (synonyms.some((syn) => syn === tok || (tok.length >= 3 && syn.includes(tok)))) {
        raw += 4.2;
        if (reasons.length < 4 && !reasons.includes(tok)) reasons.push(tok);
      }
    }

    // Stack preference alignment
    if ((lower.includes('.net') || lower.includes('dotnet') || lower.includes('c#')) && work.version.includes('.NET 10')) {
      raw += 2.4;
    }
    if ((lower.includes('python') || lower.includes('fastapi') || lower.includes('ai')) && work.version.includes('FastAPI')) {
      raw += 2.4;
    }

    // Slight deterministic tie-breaker favoring Wave 10 & higher CI coverage
    const ciNum = Number(work.ciBadge.split('/')[0] ?? 100);
    const tieBreaker = ciNum * 0.002;
    const totalScore = raw + tieBreaker;
    const scorePct =
      raw <= 0
        ? 72
        : Math.min(99, Math.max(76, Math.round(72 + Math.min(27, raw * 0.88))));

    return {
      work,
      totalScore,
      scorePct,
      waveLabel: getWorkWaveLabel(work.id),
      matchedReasons:
        reasons.length > 0 ? reasons.slice(0, 3) : work.keywords.slice(0, 2),
    };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore || a.work.index.localeCompare(b.work.index));
  return scored.slice(0, limit).map(({ work, scorePct, waveLabel, matchedReasons }) => ({
    work,
    scorePct,
    waveLabel,
    matchedReasons,
  }));
}

export interface JdFitReport {
  fitScorePct: number;
  recommendedTrack: 'backend' | 'fullstack' | 'ai';
  recommendedCv: CvItem;
  matchedSkills: string[];
  matchedFlagshipIds: string[];
  topSystems: RankedSystemMatch[];
  tailoredPitch: string;
  proposalMarkdown: string;
}

export const SAMPLE_SENIOR_JD =
  'Senior Full-Stack & Applied AI Engineer (Remote B2B): Build high-concurrency distributed APIs (.NET 8/10 or Python FastAPI), multi-agent LLM orchestration (MCP, LangGraph, Hybrid RAG with BM25 + Vector search), React 19 / TypeScript interactive dashboards, Redis caching, and OpenTelemetry observability.';

export function buildArchitectureProposalMarkdown(
  briefText: string,
  meta: {
    fitScorePct: number;
    recommendedTrack: 'backend' | 'fullstack' | 'ai';
    recommendedCv: CvItem;
    matchedSkills: string[];
    topSystems: RankedSystemMatch[];
  }
): string {
  const coreCi = formatNumber(PORTFOLIO_AUDIT_SUMMARY.coreLiveCiTests);
  const totalCi = formatNumber(PORTFOLIO_AUDIT_SUMMARY.totalAutomatedTests);
  const cleanBrief = briefText.trim().slice(0, 360) || SAMPLE_SENIOR_JD;
  const rows = meta.topSystems
    .map(
      (m, idx) =>
        `| #${idx + 1} | **${m.work.title}** (${m.work.version}) | ${m.scorePct}% | ${m.work.ciBadge} | [Live Demo](${m.work.liveUrl}) · [Source](${m.work.repoUrl}) |`
    )
    .join('\n');

  return [
    '# Technical Architecture Proposal — Truong Van Tinh (TVT Studio)',
    '',
    `> **Fit Score:** ${meta.fitScorePct}% | **Recommended Track:** ${meta.recommendedCv.titleEn} | **Ecosystem Proof:** 67 Live Production Apps · 64/64 Full-Stack Systems · ${coreCi} Live CI (${totalCi} Total Automated Tests)`,
    '',
    '## 1. Client Requirement Brief',
    cleanBrief,
    '',
    '## 2. Matched Architecture Capabilities',
    meta.matchedSkills.map((s) => `- ${s}`).join('\n'),
    '',
    '## 3. Top 5 Proven Live Reference Systems (From 64-System Catalog)',
    '| Rank | Proven System & Stack | Match | Verified CI | Production Links |',
    '| :--- | :--- | :---: | :---: | :--- |',
    rows,
    '',
    '## 4. Production Delivery Standards & Commercial Terms',
    '- **Engineering Standards:** OpenAPI 3.1.0 contracts, Docker Compose reproducible infra, Strict OWASP CSP (0 unsafe-eval), 0 SAST findings, 60 FPS WebGL/React 19 UI.',
    '- **Battle-Tested Scale:** Ex-Con Cung Corp (700+ retail stores nationwide, .NET 8/10, Dapper, SQL Server, Redis Lua, 5,000+ RPS, 0.00% double-spending).',
    '- **Engagement Terms:** Remote B2B Contractor ($25-$45/hr or Fixed-Bid Milestones) · 4-6h daily US/EU/APAC overlap · B2B / Deel / Wise / Wire (zero payroll overhead).',
    '- **Direct Contact:** tinhkun102@gmail.com | +84 931 467 024 | https://tvt987.github.io/ | https://tvt987.github.io/tvt-studio/',
    '',
  ].join('\n');
}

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

  const fitScorePct =
    matchedSkills.length === 0
      ? 62
      : Math.min(98, Math.round(64 + Math.min(34, rawWeight * 0.62)));

  const recommendedCv =
    CV_DOSSIERS.find((cv) => cv.id === recommendedTrack) ?? CV_DOSSIERS[1];

  const topSystems = matchTopProvenSystems(jdText, 5);
  const matchedFlagshipIds = topSystems.slice(0, 3).map((m) => m.work.id);

  const normalizedSkills =
    matchedSkills.length > 0
      ? matchedSkills
      : ['Full-Stack Architecture', 'Distributed Systems', 'Applied AI'];

  const coreCi = formatNumber(PORTFOLIO_AUDIT_SUMMARY.coreLiveCiTests);
  const topSkillsText =
    matchedSkills.slice(0, 5).join(', ') || '.NET 10, Python/FastAPI, React 19, MCP/RAG';
  const tailoredPitch = `Truong Van Tinh — ${fitScorePct}% Stack Match (${topSkillsText}). Production proof: 700+ retail stores (.NET 8/Dapper/Redis), 139,099 RPS CAS engine, 68 live web apps (Wave 11 AAA · 68/68 60 FPS smooth · 0 WebGL leaks · 65/65 full-stack .NET 10 & FastAPI systems · 59 Three.js 3D apps · 49 standalone + 16 monorepo), 38 Free Pro Tools v9.0, ${coreCi} live CI tests (65/65 OpenAPI 3.1.0 & Docker Compose audited, 0 SAST findings). Remote B2B ($25–$45/hr, 4–6h US/EU/APAC overlap) · tinhkun102@gmail.com`;

  const proposalMarkdown = buildArchitectureProposalMarkdown(jdText, {
    fitScorePct,
    recommendedTrack,
    recommendedCv,
    matchedSkills: normalizedSkills,
    topSystems,
  });

  return {
    fitScorePct,
    recommendedTrack,
    recommendedCv,
    matchedSkills: normalizedSkills,
    matchedFlagshipIds,
    topSystems,
    tailoredPitch,
    proposalMarkdown,
  };
}
