export type ProToolGroup = 'BUSINESS' | 'ENGINEERING';

export interface ProToolEntry {
  slug: string;
  group: ProToolGroup;
  titleEn: string;
  titleVi: string;
  keywords: string;
}

export const TOOLS_BASE_URL = 'https://tvt987.github.io/tvt-tools/';

export const PRO_TOOLS_CATALOG: ProToolEntry[] = [
  { slug: 'vietqr-pro', group: 'BUSINESS', titleEn: 'VietQR EMVCo Pro & Standee', titleVi: 'VietQR EMVCo Pro & Standee', keywords: 'napas crc16 qr csv standee' },
  { slug: 'gross-net-vn', group: 'BUSINESS', titleEn: 'VN Gross ↔ Net Salary 2026', titleVi: 'Tính Lương Gross ↔ Net 2026', keywords: 'law 109 pit tax salary vn' },
  { slug: 'invoice-a4', group: 'BUSINESS', titleEn: 'Commercial Invoice PDF A4', titleVi: 'Tạo Hóa Đơn & Báo Giá PDF A4', keywords: 'vat quote pdf vietqr billing' },
  { slug: 'image-studio', group: 'BUSINESS', titleEn: 'WebP Optimizer & Social Crop', titleVi: 'Nén Ảnh WebP & Crop Social', keywords: 'canvas compress webp og crop' },
  { slug: 'finance-lab', group: 'BUSINESS', titleEn: 'Mortgage & Break-Even Lab', titleVi: 'Lãi Vay & Hòa Vốn Startup', keywords: 'amortization ltv cac runway csv' },
  { slug: 'freelance-b2b-calc', group: 'BUSINESS', titleEn: 'B2B Freelance Rate & Deel/Wise Margin', titleVi: 'Tính Rate Freelance B2B & Phí Deel/Wise', keywords: 'usd eur retainer swift fx' },
  { slug: 'schema-forge', group: 'ENGINEERING', titleEn: 'JSON → TS / C# / Pydantic / Zod', titleVi: 'JSON → TS / C# / Pydantic / Zod', keywords: 'codegen typescript dotnet10 pydantic zod' },
  { slug: 'crypto-lab', group: 'ENGINEERING', titleEn: 'JWT HS256 & Web Crypto Lab', titleVi: 'JWT HS256 & Web Crypto Lab', keywords: 'jwt sha256 hmac uuidv7 entropy' },
  { slug: 'regex-lab', group: 'ENGINEERING', titleEn: 'Visual Regex & ReDoS Auditor', titleVi: 'Regex Debugger & Quét ReDoS', keywords: 'regex redos backtracking cccd mst' },
  { slug: 'sql-studio', group: 'ENGINEERING', titleEn: 'SQL Linter & Live SVG ERD', titleVi: 'SQL Formatter & Vẽ Sơ Đồ ERD', keywords: 'sql ddl erd diagram index' },
  { slug: 'design-tokens', group: 'ENGINEERING', titleEn: 'OKLCH Scale & WCAG AAA Lab', titleVi: 'Bảng Màu OKLCH & WCAG AAA', keywords: 'oklch palette contrast tailwind4' },
  { slug: 'api-diff-lab', group: 'ENGINEERING', titleEn: 'OpenAPI 3.1 Linter & SLA Latency', titleVi: 'Kiểm Toán OpenAPI 3.1 & SLA Latency', keywords: 'openapi31 diff breaking p99' },
  { slug: 'prompt-guard-lint', group: 'ENGINEERING', titleEn: 'OWASP Prompt-Guard & MCP SHA-256 Lint', titleVi: 'Quét OWASP Prompt-Injection & MCP SHA-256', keywords: 'owasp llm injection pii mcp' },
  { slug: 'gpu-vram-finops', group: 'ENGINEERING', titleEn: 'LLM GPU VRAM & vLLM FinOps Calc', titleVi: 'Tính VRAM GPU LLM & Chi Phí vLLM FinOps', keywords: 'vram h100 b200 vllm moe' },
  { slug: 'cbam-carbon-calc', group: 'BUSINESS', titleEn: 'EU CBAM 2026 Tariff & VN Export Calc', titleVi: 'Tính Thuế Carbon EU CBAM 2026 Xuất Khẩu VN', keywords: 'cbam carbon ets steel aluminium' },
  { slug: 'cidr-subnet-viz', group: 'ENGINEERING', titleEn: 'CIDR Subnet Planner, VLSM & Overlap Viz', titleVi: 'Quy Hoạch CIDR Subnet, Chia VLSM & Trùng Mạng', keywords: 'cidr ipv4 ipv6 vlsm vpc' },
  { slug: 'cron-quartz-sim', group: 'ENGINEERING', titleEn: 'Cron / K8s CronJob & 20-Run Multi-TZ Sim', titleVi: 'Cron / K8s CronJob & 20 Mốc Đa Múi Giờ', keywords: 'cron quartz k8s schedule yaml' },
  { slug: 'semver-changelog-lint', group: 'ENGINEERING', titleEn: 'SemVer 2.0 Resolver & Changelog Generator', titleVi: 'SemVer 2.0 Range & Tạo Release Changelog', keywords: 'semver conventional commits changelog' },
  { slug: 'base64-hex-codec', group: 'ENGINEERING', titleEn: 'Binary Hex-Dump, Base64URL, Varint & CRC32', titleVi: 'Hex-Dump Nhị Phân, Base64URL, Varint & CRC32', keywords: 'hex base64 protobuf varint crc32' },
  { slug: 'csp-cors-builder', group: 'ENGINEERING', titleEn: 'OWASP CSP, CORS & Security Headers Grader', titleVi: 'Dựng OWASP CSP, CORS & Chấm Điểm Header (0–100)', keywords: 'csp cors security headers nginx' },
  { slug: 'docker-compose-lint', group: 'ENGINEERING', titleEn: 'Dockerfile & Compose Security/Size Linter', titleVi: 'Kiểm Toán Bảo Mật & Size Dockerfile / Compose', keywords: 'docker compose cis hadolint security' },
  { slug: 'graphql-schema-diff', group: 'ENGINEERING', titleEn: 'GraphQL SDL Breaking Diff & Query Guard', titleVi: 'So Sánh Breaking GraphQL SDL & Độ Sâu Query', keywords: 'graphql sdl breaking depth dos' },
  { slug: 'hash-hmac-workbench', group: 'ENGINEERING', titleEn: 'WebCrypto Hash, HMAC, SRI & UUIDv7 Bench', titleVi: 'WebCrypto SHA-256/384/512, HMAC, SRI & UUIDv7', keywords: 'webcrypto sha512 hmac sri uuidv7' },
  { slug: 'saas-unit-econ', group: 'BUSINESS', titleEn: 'SaaS LTV/CAC, Payback, Rule-of-40 & NRR', titleVi: 'SaaS Unit Econ: LTV/CAC, Rule-of-40 & NRR', keywords: 'saas ltv cac nrr grr rule40' },
  { slug: 'cloud-finops-tco', group: 'BUSINESS', titleEn: 'AWS vs GCP vs Azure vs Bare-Metal 3-Yr TCO', titleVi: 'TCO 3 Năm: AWS vs GCP vs Azure vs Bare-Metal', keywords: 'finops aws gcp azure tco gpu' },
  { slug: 'sla-uptime-budget', group: 'BUSINESS', titleEn: 'SRE SLA Uptime & Burn-Rate Alert Calc', titleVi: 'SRE SLA Uptime & Error Budget Burn-Rate', keywords: 'sre sla uptime prometheus error budget' },
  { slug: 'vn-bhxh-si-2026', group: 'BUSINESS', titleEn: 'Vietnam 2026 Employer Cost & BHXH/KPCD', titleVi: 'Chi Phí Chủ DN VN 2026 (BHXH 17.5% + KPCĐ 2%)', keywords: 'bhxh bhyt bhtn kpcd employer vn' },
  { slug: 'fx-remittance-calc', group: 'BUSINESS', titleEn: 'Remote USD/EUR → VND Net-Payout Compare', titleVi: 'So Sánh Kênh Rút USD/EUR → VNĐ (Wise/Deel/Wire)', keywords: 'fx wise deel wire payoneer vnd' },
  { slug: 'equity-esop-model', group: 'BUSINESS', titleEn: 'Startup ESOP 48m Vesting & 3x–10x Exit Tax', titleVi: 'Mô Phỏng ESOP 48 Tháng, Pha Loãng & Exit 3x–10x', keywords: 'esop vesting dilution cliff exit' },
  { slug: 'meeting-tz-overlap', group: 'BUSINESS', titleEn: 'Global Team Timezone Overlap Planner', titleVi: 'Lập Lịch Trùng Múi Giờ Toàn Cầu (VN/US/EU/SGP/TYO)', keywords: 'timezone dst overlap remote meeting' },
  { slug: 'openapi-mock-studio', group: 'ENGINEERING', titleEn: 'OpenAPI 3.0/3.1 Mock Studio & Client Codegen', titleVi: 'OpenAPI 3.0/3.1 Mock Studio & Sinh Code Client', keywords: 'openapi swagger mock yaml json curl httpx httpclient' },
  { slug: 'k8s-hpa-cost-sim', group: 'ENGINEERING', titleEn: 'K8s HPA/VPA Burst & EKS/GKE Cost Simulator', titleVi: 'Mô Phỏng K8s HPA/VPA Burst & Chi Phí EKS/GKE', keywords: 'k8s kubernetes hpa vpa oomkill eks gke binpacking finops' },
  { slug: 'mermaid-arch-studio', group: 'ENGINEERING', titleEn: '0-CDN Local Mermaid Architecture SVG Studio', titleVi: 'Studio Sơ Đồ Kiến Trúc Mermaid SVG (0-CDN)', keywords: 'mermaid flowchart sequence c4 erd architecture svg diagram' },
  { slug: 'jwt-oauth-pkce-lab', group: 'ENGINEERING', titleEn: 'WebCrypto OAuth2 PKCE S256 & JWKS Auditor', titleVi: 'Phòng Lab OAuth2 PKCE S256 & Kiểm Toán JWKS', keywords: 'jwt oauth2 pkce s256 oidc jwks rfc7638 webcrypto' },
  { slug: 'b2b-contract-roi', group: 'BUSINESS', titleEn: 'B2B Hourly vs Fixed-Bid vs Retainer Yield Calc', titleVi: 'So Sánh Hiệu Suất Hợp Đồng B2B (Giờ / Khoán / Retainer)', keywords: 'b2b contract hourly fixed-bid retainer scope creep vn tax' },
  { slug: 'ai-agent-token-roi', group: 'BUSINESS', titleEn: 'AI Agent & RAG Token Caching / vLLM FinOps ROI', titleVi: 'Kinh Tế Token AI Agent / RAG, Prompt Caching & vLLM', keywords: 'ai agent rag token prompt caching vllm break-even finops' },
  { slug: 'arch-auditor', group: 'ENGINEERING', titleEn: 'SQL DDL + OpenAPI 3.1 Architecture Auditor', titleVi: 'Kiểm Toán Kiến Trúc SQL DDL + OpenAPI 3.1', keywords: 'sql ddl openapi auditor index concurrently concurrency redis lua idempotency finops' },
  { slug: 'chaos-slo-lab', group: 'ENGINEERING', titleEn: 'SRE Chaos, HDR Histogram & SLO Burn-Rate Lab', titleVi: 'Phòng Lab SRE Chaos, HDR Latency & SLO Burn-Rate', keywords: 'chaos slo sre hdr histogram latency p99 p999 burnrate mttr error budget replay splitmix32' },
];

export const PRO_TOOLS_VERSION = 'v9.0';
export const PRO_TOOLS_COUNT = PRO_TOOLS_CATALOG.length;
