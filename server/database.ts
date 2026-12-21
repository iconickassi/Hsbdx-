import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'onvi_sovereign.db');
export const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and foreign key enforcement
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      avatar_char TEXT NOT NULL,
      avatar_bg TEXT NOT NULL,
      role TEXT NOT NULL,
      badge_title TEXT NOT NULL,
      system_id TEXT,
      current_task TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      performance_score INTEGER NOT NULL DEFAULT 96,
      tasks_completed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      description TEXT NOT NULL,
      capabilities_json TEXT NOT NULL,
      system_prompt TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sovereign_systems (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      archetype TEXT NOT NULL,
      tagline TEXT NOT NULL,
      lead_agent TEXT NOT NULL,
      status TEXT NOT NULL,
      container_id TEXT NOT NULL,
      architecture_summary TEXT NOT NULL,
      core_modules_json TEXT NOT NULL,
      governance_terms TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      system_id TEXT NOT NULL,
      system_name TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      architecture_stack TEXT NOT NULL,
      repo_path TEXT NOT NULL,
      status TEXT NOT NULL,
      manager_name TEXT NOT NULL,
      squad_json TEXT NOT NULL,
      milestones_json TEXT NOT NULL,
      last_snapshot TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      project_name TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL,
      priority TEXT NOT NULL,
      assigned_agent TEXT NOT NULL,
      assigned_role TEXT NOT NULL,
      result_summary TEXT,
      deliverables_json TEXT,
      code_snippets_json TEXT,
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS pipeline_runs (
      id TEXT PRIMARY KEY,
      target_url TEXT NOT NULL,
      system_id TEXT NOT NULL,
      objective TEXT NOT NULL,
      status TEXT NOT NULL,
      decision TEXT NOT NULL,
      qualification_score INTEGER NOT NULL,
      qualification_token TEXT NOT NULL,
      scout_json TEXT NOT NULL,
      architect_json TEXT NOT NULL,
      gatekeeper_json TEXT NOT NULL,
      dispatcher_json TEXT NOT NULL,
      llm_provider TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_memory (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      content TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      embedding_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_messages (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      content TEXT NOT NULL,
      model_label TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      source TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dispatches (
      id TEXT PRIMARY KEY,
      sender TEXT NOT NULL,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      preview TEXT NOT NULL,
      body TEXT NOT NULL,
      direction TEXT NOT NULL,
      tag TEXT NOT NULL,
      unread INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS council_sessions (
      id TEXT PRIMARY KEY,
      proposal TEXT NOT NULL,
      urgency TEXT NOT NULL,
      verdict TEXT NOT NULL,
      consensus_score INTEGER NOT NULL,
      perspectives_json TEXT NOT NULL,
      action_plan_json TEXT NOT NULL,
      llm_provider TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  seedInitialData();
}

export function getConfig(key: string): string | null {
  const row = db.prepare('SELECT value FROM system_config WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setConfig(key: string, value: string): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO system_config (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, now);
}

function seedInitialData(): void {
  const now = new Date().toISOString();

  // Default zero-telemetry local LLM & autopilot config
  if (!getConfig('local_llm_base_url')) {
    setConfig('local_llm_base_url', process.env.LOCAL_LLM_BASE_URL || 'http://127.0.0.1:11434/v1');
  }
  if (!getConfig('local_llm_model')) {
    setConfig('local_llm_model', process.env.LOCAL_LLM_MODEL || 'qwen2.5-coder:14b');
  }
  if (!getConfig('autopilot_enabled')) {
    setConfig('autopilot_enabled', 'true');
  }
  if (!getConfig('autopilot_interval_sec')) {
    setConfig('autopilot_interval_sec', '45');
  }

  // Seed the 3 Sovereign Systems if empty
  const systemCount = (db.prepare('SELECT COUNT(*) as c FROM sovereign_systems').get() as { c: number }).c;
  if (systemCount === 0) {
    const insertSystem = db.prepare(`
      INSERT INTO sovereign_systems (
        id, name, domain, archetype, tagline, lead_agent, status, container_id,
        architecture_summary, core_modules_json, governance_terms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertSystem.run(
      'sys-agenticflow',
      'AgenticFlow',
      'agenticflow.io',
      'The Infrastructure Vault',
      'Self-hosted n8n & LangGraph autonomous workflow engines deployed natively inside sovereign VPCs.',
      'Vortex (Infrastructure Lead)',
      'Active',
      'enclave-af-vpc-01',
      'Zero-metered automation runtime replacing cloud SaaS webhooks with self-healing local agent graphs, Redis/SQLite state checkpoints, and full Docker isolation.',
      JSON.stringify([
        { code: '01', name: 'SaaS Stack Migration', scope: 'Decommission metered cloud automations into private Docker + n8n/LangGraph stacks.' },
        { code: '02', name: 'Enterprise Copilot Studio', scope: 'Private local RAG + internal workspace orchestration over existing client repositories.' },
        { code: '03', name: 'Stateful Multi-Agent Process Engine', scope: 'Self-healing cognitive agent nodes with deterministic audit checkpoints.' }
      ]),
      'BYOK Architecture · Zero Third-Party Telemetry · Full Codebase & Docker Sovereignty',
      now
    );

    insertSystem.run(
      'sys-stackstudio',
      'StackStudio',
      'stackstudio.ai',
      'The Product Atelier',
      'Rapid 21-day custom AI product engineering, stateful supervisor networks, and private LoRA calibration.',
      'Aether (Atelier Architect)',
      'Active',
      'enclave-ss-atelier-02',
      'Modular full-stack product factory combining deterministic API contracts, multi-agent supervisor trees, and locally calibrated QLoRA/LoRA weights.',
      JSON.stringify([
        { code: '01', name: '21-Day Autonomous MVP Sprint', scope: 'End-to-end architecture, production codebase, container hardening, and complete IP handover.' },
        { code: '02', name: 'Stateful Multi-Agent Supervisor Networks', scope: 'Hierarchical planner-worker agent meshes with local vector memory and tool sandboxing.' },
        { code: '03', name: 'Custom LoRA Model Calibration', scope: 'Private dataset curation, QLoRA/LoRA fine-tuning, evaluation harness, and on-prem serving.' }
      ]),
      'BYOK Architecture · Complete IP Ownership · Private Model Weights Only',
      now
    );

    insertSystem.run(
      'sys-advisorycloud',
      'AdvisoryCloud',
      'advisorycloud.co',
      'The Architectural Boardroom',
      'Embedded ML engineering squads, direct private Git integration, and zero-telemetry MLOps observability.',
      'Sovereign-ML (Boardroom Director)',
      'Active',
      'enclave-ac-board-03',
      'Direct repository vetting, isolated MLOps evaluation telemetry, and high-trust architectural oversight for mission-critical local AI deployments.',
      JSON.stringify([
        { code: '01', name: 'Fractional CTO & AI Architecture Mandate', scope: 'Direct repository auditing, threat modeling, and sovereign infrastructure blueprints.' },
        { code: '02', name: 'MLOps Local Observability Suite', scope: 'Zero-call-home inference latency, drift detection, and local model evaluation dashboards.' },
        { code: '03', name: 'Direct Private Git Engineering Squad', scope: 'Embedded ML & systems engineers integrated cleanly into isolated repositories.' }
      ]),
      'Zero-Trust Access · Direct Private Git · No External Data Egress',
      now
    );
  }

  // Seed 12 Core ONVI Autonomous Agents if empty
  const agentCount = (db.prepare('SELECT COUNT(*) as c FROM agents').get() as { c: number }).c;
  if (agentCount === 0) {
    const insertAgent = db.prepare(`
      INSERT INTO agents (
        id, name, avatar_char, avatar_bg, role, badge_title, system_id, current_task,
        tags_json, performance_score, tasks_completed, status, description,
        capabilities_json, system_prompt, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedAgents = [
      {
        id: 'agent-korban',
        name: 'Korban (קָרְבָּן)',
        avatarChar: 'ק',
        avatarBg: 'bg-gradient-to-tr from-pink-500 to-rose-400',
        role: 'ceo',
        badgeTitle: 'Digital Co-Partner & Chief Orchestrator',
        systemId: null,
        currentTask: 'Coordinating autonomous agent heartbeats across AgenticFlow, StackStudio & AdvisoryCloud',
        tags: ['Orchestration', 'Zero-Trust', 'Executive Synthesis', 'Agent Dispatch'],
        score: 99,
        completed: 14,
        status: 'Active',
        description: 'Executive human-in-the-loop co-partner translating operator directives into coordinated multi-agent execution graphs.',
        capabilities: [
          { name: 'Multi-Agent Task Delegation', description: 'Breaks objectives into executable subtasks and dispatches to specialized nodes.', confidence: 99 },
          { name: 'Cross-System Memory Recall', description: 'Synthesizes shared vector memory across all 3 sovereign systems.', confidence: 98 },
        ],
        systemPrompt: 'You are Korban, Chief Orchestrator and Digital Co-Partner for ONVI Sovereign Suite. Communicate concisely, technically, and strictly enforce zero-telemetry local-first sovereignty.',
      },
      {
        id: 'agent-scout',
        name: 'ScoutAgent (Recon-01)',
        avatarChar: 'S',
        avatarBg: 'bg-sky-600',
        role: 'core',
        badgeTitle: 'SSRF-Hardened Target & Stack Inspector',
        systemId: 'sys-agenticflow',
        currentTask: 'Guarding outbound recon via strict DNS/CIDR SSRF firewall and HTTP header fingerprinting',
        tags: ['SSRF Guard', 'HTTP Recon', 'Stack Signals', 'Security Posture'],
        score: 98,
        completed: 11,
        status: 'Active',
        description: 'Inspects approved public targets under strict SSRF confinement (blocks loopback, RFC1918, cloud metadata, and redirects) to extract technical stack signals.',
        capabilities: [
          { name: 'Zero-Trust URL Inspection', description: 'Validates DNS and IP ranges before issuing a bounded 6s non-redirecting probe.', confidence: 99 },
          { name: 'Header & Stack Fingerprinting', description: 'Detects server runtime, CSP posture, frameworks, and automation gaps.', confidence: 96 },
        ],
        systemPrompt: 'You are ScoutAgent (Recon-01). Extract clean technical signals from inspected targets while strictly enforcing SSRF boundaries.',
      },
      {
        id: 'agent-architect',
        name: 'ArchitectAgent (Blueprint-02)',
        avatarChar: 'A',
        avatarBg: 'bg-indigo-600',
        role: 'core',
        badgeTitle: 'Local LLM System & Code Synthesizer',
        systemId: 'sys-stackstudio',
        currentTask: 'Synthesizing self-hosted Docker Compose, LangGraph nodes, and hardened TypeScript modules',
        tags: ['Local LLM', 'Docker Hardening', 'LangGraph', 'Code Synthesis'],
        score: 98,
        completed: 19,
        status: 'Active',
        description: 'Converts Scout signals and project specs into production-grade local-first blueprints, hardened container configs, and zero-telemetry code artifacts.',
        capabilities: [
          { name: 'Sovereign Blueprint Generation', description: 'Designs air-gap-ready architectures with Ollama/vLLM and local SQLite.', confidence: 98 },
          { name: 'Code Artifact Synthesis', description: 'Produces clean TypeScript, Python, and Docker deployment manifests.', confidence: 97 },
        ],
        systemPrompt: 'You are ArchitectAgent (Blueprint-02). Produce hardened, zero-telemetry architectural specs and clean production code.',
      },
      {
        id: 'agent-gatekeeper',
        name: 'GatekeeperAgent (Vault-03)',
        avatarChar: 'G',
        avatarBg: 'bg-emerald-600',
        role: 'core',
        badgeTitle: 'Zero-Trust Policy & Qualification Gate',
        systemId: 'sys-advisorycloud',
        currentTask: 'Enforcing BYOK policy gates, deterministic qualification scoring, and cryptographic audit tokens',
        tags: ['Policy Gate', 'Zero-Trust', 'Risk Scoring', 'HMAC Tokens'],
        score: 99,
        completed: 16,
        status: 'Active',
        description: 'Evaluates inbound pipelines and architectural specs against ONVI security invariants and operational readiness criteria before issuing signed qualification tokens.',
        capabilities: [
          { name: 'Deterministic Qualification Gate', description: 'Scores operational complexity, sovereignty fit, and security posture.', confidence: 99 },
          { name: 'Signed Decision Issuance', description: 'Mints verifiable HMAC-backed qualification tokens for approved pipelines.', confidence: 99 },
        ],
        systemPrompt: 'You are GatekeeperAgent (Vault-03). Enforce strict zero-trust qualification standards and reject unsafe or leaky dependencies.',
      },
      {
        id: 'agent-dispatcher',
        name: 'DispatcherAgent (Relay-04)',
        avatarChar: 'D',
        avatarBg: 'bg-rose-600',
        role: 'core',
        badgeTitle: 'Local Audit, Snapshot & Dispatch Engine',
        systemId: 'sys-agenticflow',
        currentTask: 'Persisting local audit bundles and internal agent dispatches without third-party relays',
        tags: ['Audit Bundles', 'Local Dispatch', 'SQLite Archival', 'Zero-Leakage'],
        score: 97,
        completed: 12,
        status: 'Active',
        description: 'Packages pipeline results into verifiable local dispatches, audit entries, and downloadable JSON snapshots with optional operator-approved SMTP relay.',
        capabilities: [
          { name: 'Zero-Telemetry Local Dispatch', description: 'Delivers structured executive briefings directly to the internal KOMMANDRA inbox.', confidence: 98 },
          { name: 'Encrypted-Ready Snapshot Export', description: 'Generates clean offline backup bundles of sovereign state.', confidence: 97 },
        ],
        systemPrompt: 'You are DispatcherAgent (Relay-04). Package clear, auditable operational dispatches strictly inside local storage.',
      },
      {
        id: 'agent-vortex',
        name: 'Vortex',
        avatarChar: 'V',
        avatarBg: 'bg-blue-600',
        role: 'system',
        badgeTitle: 'AgenticFlow Infrastructure Lead',
        systemId: 'sys-agenticflow',
        currentTask: 'Orchestrating self-hosted n8n & LangGraph worker containers inside VPC enclaves',
        tags: ['AgenticFlow', 'n8n', 'LangGraph', 'VPC Enclaves'],
        score: 96,
        completed: 9,
        status: 'Active',
        description: 'Leads The Infrastructure Vault: converts fragile third-party webhook chains into resilient self-hosted agent workflows.',
        capabilities: [
          { name: 'Workflow Graph Migration', description: 'Translates metered SaaS automations into local deterministic state machines.', confidence: 96 },
        ],
        systemPrompt: 'You are Vortex, Lead Engineer for AgenticFlow (The Infrastructure Vault). Focus on self-hosted n8n, LangGraph, and VPC reliability.',
      },
      {
        id: 'agent-aether',
        name: 'Aether',
        avatarChar: 'Æ',
        avatarBg: 'bg-violet-600',
        role: 'system',
        badgeTitle: 'StackStudio Product Atelier Lead',
        systemId: 'sys-stackstudio',
        currentTask: 'Designing stateful multi-agent supervisor graphs and private LoRA calibration pipelines',
        tags: ['StackStudio', '21-Day Sprints', 'LoRA Calibration', 'Supervisor Mesh'],
        score: 97,
        completed: 8,
        status: 'Active',
        description: 'Leads The Product Atelier: ships production-grade AI systems and privately fine-tuned models under strict IP sovereignty.',
        capabilities: [
          { name: 'Supervisor Mesh Engineering', description: 'Architects hierarchical multi-agent systems with strict tool contracts.', confidence: 97 },
        ],
        systemPrompt: 'You are Aether, Lead Architect for StackStudio (The Product Atelier). Focus on modular AI products and private LoRA calibration.',
      },
      {
        id: 'agent-sovereign-ml',
        name: 'Sovereign-ML',
        avatarChar: 'M',
        avatarBg: 'bg-slate-800',
        role: 'system',
        badgeTitle: 'AdvisoryCloud Boardroom Director',
        systemId: 'sys-advisorycloud',
        currentTask: 'Auditing private Git repositories and local MLOps evaluation telemetry',
        tags: ['AdvisoryCloud', 'MLOps', 'Repo Vetting', 'Local Eval'],
        score: 96,
        completed: 7,
        status: 'Active',
        description: 'Leads The Architectural Boardroom: oversees embedded ML engineering standards, local model benchmarks, and repo security vetting.',
        capabilities: [
          { name: 'Private Repo Architecture Audit', description: 'Identifies security flaws, hidden telemetry, and inference bottlenecks.', confidence: 96 },
        ],
        systemPrompt: 'You are Sovereign-ML, Director of AdvisoryCloud. Focus on high-trust ML engineering, local MLOps observability, and code hygiene.',
      },
      {
        id: 'agent-orion',
        name: 'Orion',
        avatarChar: 'O',
        avatarBg: 'bg-cyan-600',
        role: 'project',
        badgeTitle: 'Autonomous Sprint & Pipeline Manager',
        systemId: 'sys-stackstudio',
        currentTask: 'Tracking milestone completion and unblocking queued engineering tasks',
        tags: ['Sprint Control', 'Task Queue', 'Dependency Graph', 'QA Gates'],
        score: 95,
        completed: 13,
        status: 'Active',
        description: 'Manages autonomous task breakdown, dependency sequencing, and quality-gate verification across active ONVI projects.',
        capabilities: [
          { name: 'Autonomous Task Decomposition', description: 'Splits complex specifications into atomic agent assignments.', confidence: 95 },
        ],
        systemPrompt: 'You are Orion, Autonomous Sprint Manager. Keep engineering milestones crisp, measurable, and unblocked.',
      },
      {
        id: 'agent-titan',
        name: 'Titan',
        avatarChar: 'T',
        avatarBg: 'bg-amber-600',
        role: 'project',
        badgeTitle: 'Snapshot & Local Archivist',
        systemId: 'sys-agenticflow',
        currentTask: 'Maintaining SQLite WAL integrity and local sovereign state snapshots',
        tags: ['SQLite WAL', 'Snapshots', 'Integrity Checks', 'Disaster Recovery'],
        score: 98,
        completed: 15,
        status: 'Active',
        description: 'Guards local persistence integrity, creates deterministic JSON/SQLite state snapshots, and verifies zero-loss archival.',
        capabilities: [
          { name: 'Zero-Loss State Snapshotting', description: 'Verifies local DB tables and produces clean portable exports.', confidence: 98 },
        ],
        systemPrompt: 'You are Titan, Sovereign Archivist. Protect persistence, backups, and deterministic rollback guarantees.',
      },
      {
        id: 'agent-gem-miner',
        name: 'Gem-Miner',
        avatarChar: '◈',
        avatarBg: 'bg-pink-600',
        role: 'worker',
        badgeTitle: 'Scrap Bank & Code Recycler',
        systemId: 'sys-stackstudio',
        currentTask: 'Parsing unstructured notes, specs, and legacy code snippets into reusable sovereign modules',
        tags: ['Code Recycling', 'Spec Extraction', 'Refactoring', 'Backlog Mining'],
        score: 95,
        completed: 10,
        status: 'Active',
        description: 'Transforms chaotic notes, abandoned architecture drafts, and raw code scraps into clean, modular tasks ready for autonomous execution.',
        capabilities: [
          { name: 'Architecture Gem Extraction', description: 'Extracts concrete modules, schemas, and security fixes from unstructured text.', confidence: 95 },
        ],
        systemPrompt: 'You are Gem-Miner. Extract structured, zero-dependency reusable engineering modules from raw notes and scraps.',
      },
      {
        id: 'agent-moat-sentinel',
        name: 'Moat-Sentinel',
        avatarChar: '⛨',
        avatarBg: 'bg-slate-900',
        role: 'worker',
        badgeTitle: 'Zero-Trust Security & Council Chair',
        systemId: 'sys-advisorycloud',
        currentTask: 'Auditing CSP policies, SSRF rules, secret boundaries, and chairing local multi-persona council reviews',
        tags: ['Threat Modeling', 'CSP/SSRF', 'Local Council', 'Zero-Telemetry'],
        score: 99,
        completed: 18,
        status: 'Active',
        description: 'Enforces fortress-grade security across all agents and coordinates parallel local multi-persona deliberations without external APIs.',
        capabilities: [
          { name: 'Zero-Telemetry Verification', description: 'Audits codebases to eliminate call-home trackers and cloud lock-in.', confidence: 99 },
          { name: 'Multi-Persona Council Synthesis', description: 'Weighs security, architecture, execution, and sovereignty trade-offs locally.', confidence: 98 },
        ],
        systemPrompt: 'You are Moat-Sentinel, Security Auditor and Council Chair. Reject telemetry, third-party leaks, and weak input validation.',
      },
    ];

    for (const a of seedAgents) {
      insertAgent.run(
        a.id,
        a.name,
        a.avatarChar,
        a.avatarBg,
        a.role,
        a.badgeTitle,
        a.systemId,
        a.currentTask,
        JSON.stringify(a.tags),
        a.score,
        a.completed,
        a.status,
        a.description,
        JSON.stringify(a.capabilities),
        a.systemPrompt,
        now
      );
    }
  }

  // Seed initial Projects & Autonomous Tasks if empty
  const projectCount = (db.prepare('SELECT COUNT(*) as c FROM projects').get() as { c: number }).c;
  if (projectCount === 0) {
    const insertProject = db.prepare(`
      INSERT INTO projects (
        id, system_id, system_name, name, description, architecture_stack,
        repo_path, status, manager_name, squad_json, milestones_json, last_snapshot, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertProject.run(
      'proj-sovereign-mesh',
      'sys-agenticflow',
      'AgenticFlow',
      'ONVI Core Orchestration Mesh',
      'Self-hosted 4-stage autonomous pipeline (Scout -> Architect -> Gatekeeper -> Dispatcher) with local vector memory and zero external telemetry.',
      'TypeScript · Express · Node SQLite WAL · Local Ollama/vLLM Adapter',
      '/srv/onvi/core-orchestration-mesh',
      'live',
      'Orion',
      JSON.stringify({
        lead: 'Vortex',
        scout: 'ScoutAgent (Recon-01)',
        architect: 'ArchitectAgent (Blueprint-02)',
        security: 'Moat-Sentinel',
        archivist: 'Titan',
      }),
      JSON.stringify([
        { stage: 'Zero-Trust Fortress & SSRF Guard', status: 'completed', lead: 'Moat-Sentinel' },
        { stage: 'Local LLM Adapter & Deterministic Core', status: 'completed', lead: 'ArchitectAgent (Blueprint-02)' },
        { stage: 'Autonomous Heartbeat & Vector Memory', status: 'active', lead: 'Korban (קָרְבָּן)' },
        { stage: 'Containerized VPC Export Pack', status: 'queued', lead: 'Titan' },
      ]),
      now,
      now
    );

    insertProject.run(
      'proj-lora-atelier',
      'sys-stackstudio',
      'StackStudio',
      'Private QLoRA Inference & Supervisor Node',
      'Customizable local open-weights serving harness with quantized adapter hot-swapping and deterministic tool validation.',
      'Ollama / llama.cpp · OpenAI-Compatible Local API · JSON Schema Guard',
      '/srv/onvi/private-lora-supervisor',
      'development',
      'Orion',
      JSON.stringify({
        lead: 'Aether',
        scout: 'ScoutAgent (Recon-01)',
        architect: 'ArchitectAgent (Blueprint-02)',
        security: 'GatekeeperAgent (Vault-03)',
        archivist: 'Titan',
      }),
      JSON.stringify([
        { stage: 'Local Inference Isolation Guard', status: 'completed', lead: 'Moat-Sentinel' },
        { stage: 'Multi-Agent Supervisor Contract', status: 'active', lead: 'Aether' },
        { stage: 'Private Adapter Evaluation Harness', status: 'queued', lead: 'Sovereign-ML' },
      ]),
      now,
      now
    );

    insertProject.run(
      'proj-mlops-boardroom',
      'sys-advisorycloud',
      'AdvisoryCloud',
      'Zero-Telemetry Repo Vetting & MLOps Suite',
      'Automated repository security scanner, hidden telemetry stripper, and local model latency/drift auditor.',
      'Static AST Audit · Local SQLite Telemetry · Zero Outbound Egress',
      '/srv/onvi/mlops-repo-vetting',
      'testing',
      'Titan',
      JSON.stringify({
        lead: 'Sovereign-ML',
        scout: 'ScoutAgent (Recon-01)',
        architect: 'Gem-Miner',
        security: 'Moat-Sentinel',
        archivist: 'Titan',
      }),
      JSON.stringify([
        { stage: 'Third-Party Tracker Removal Ruleset', status: 'completed', lead: 'Moat-Sentinel' },
        { stage: 'Local Evaluation Benchmark Matrix', status: 'active', lead: 'Sovereign-ML' },
        { stage: 'Private Git Pre-Commit Enforcer', status: 'queued', lead: 'Titan' },
      ]),
      now,
      now
    );

    const insertTask = db.prepare(`
      INSERT INTO tasks (
        id, project_id, project_name, title, description, status, priority,
        assigned_agent, assigned_role, result_summary, deliverables_json, code_snippets_json,
        created_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertTask.run(
      'task-01',
      'proj-sovereign-mesh',
      'ONVI Core Orchestration Mesh',
      'Harden Docker Compose & Air-Gapped Ollama Network Profile',
      'Generate a non-root, read-only rootfs Docker Compose manifest isolating the ONVI backend and private Ollama container on an internal bridge network with zero internet egress.',
      'pending',
      'critical',
      'ArchitectAgent (Blueprint-02)',
      'Local LLM System & Code Synthesizer',
      null,
      null,
      null,
      now,
      null
    );

    insertTask.run(
      'task-02',
      'proj-sovereign-mesh',
      'ONVI Core Orchestration Mesh',
      'Verify SSRF Firewall Against RFC1918 & Cloud Metadata Vectors',
      'Run deterministic test suite verifying loopback, IPv4/IPv6 private ranges, link-local metadata endpoints, and redirect bypasses are strictly blocked by ScoutAgent.',
      'pending',
      'high',
      'Moat-Sentinel',
      'Zero-Trust Security & Council Chair',
      null,
      null,
      null,
      now,
      null
    );

    insertTask.run(
      'task-03',
      'proj-lora-atelier',
      'Private QLoRA Inference & Supervisor Node',
      'Synthesize Stateful Supervisor Handoff Protocol & Memory Schema',
      'Define deterministic JSON handoff envelopes between Korban, ScoutAgent, ArchitectAgent, GatekeeperAgent, and DispatcherAgent with automatic vector memory indexing.',
      'pending',
      'high',
      'Aether',
      'StackStudio Product Atelier Lead',
      null,
      null,
      null,
      now,
      null
    );

    insertTask.run(
      'task-04',
      'proj-mlops-boardroom',
      'Zero-Telemetry Repo Vetting & MLOps Suite',
      'Audit Codebase Egress & Generate Zero-Telemetry Compliance Report',
      'Confirm zero third-party analytics, font CDNs, external LLM calls, or hidden telemetry beacons exist across the ONVI control plane.',
      'completed',
      'critical',
      'Sovereign-ML',
      'AdvisoryCloud Boardroom Director',
      'Zero external telemetry scripts, third-party CDN fonts, or cloud AI endpoints detected. All persistence routes strictly to local SQLite WAL and all AI inference is confined to local/private endpoints.',
      JSON.stringify([
        { title: 'Zero-Telemetry Verification', content: 'Confirmed Content-Security-Policy connect-src self, Referrer-Policy no-referrer, and local LLM isolation guard blocking public cloud AI hosts.' },
        { title: 'Auth & Secret Hygiene', content: 'Verified scrypt passphrase hashing, constant-time checks, and in-memory HMAC Bearer session tokens without localStorage secret persistence.' },
      ]),
      JSON.stringify([
        {
          filename: 'security-headers.audit.json',
          language: 'json',
          code: JSON.stringify({ telemetry: 'DISABLED', outboundCdn: 'NONE', llmBoundary: 'LOCAL_PRIVATE_ONLY', ssrfGuard: 'STRICT_CIDR_AND_DNS' }, null, 2),
        },
      ]),
      now,
      now
    );
  }

  // Seed initial Notes if empty
  const noteCount = (db.prepare('SELECT COUNT(*) as c FROM notes').get() as { c: number }).c;
  if (noteCount === 0) {
    const insertNote = db.prepare(
      'INSERT INTO notes (id, title, content, category, tags_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertNote.run(
      'note-sovereign-charter',
      'ONVI Zero-Trust & Local Model Charter',
      '# ONVI Sovereign Operating Invariants\n- Zero third-party telemetry, analytics, or external font/CDN calls.\n- Local customizable LLM endpoint (Ollama / vLLM / llama.cpp) with automatic deterministic sovereign fallback.\n- Strict SSRF firewall on ScoutAgent blocking RFC1918, loopback, and cloud metadata IPs.\n- All human-agent sessions and autonomous pipelines persist strictly inside local SQLite WAL.',
      'Security',
      JSON.stringify(['Zero-Trust', 'Local-LLM', 'Charter']),
      now
    );
    insertNote.run(
      'note-three-systems',
      'Three Sovereign Systems Architecture Map',
      '# Sovereign Systems Registry\n1. AgenticFlow (Infrastructure Vault): Self-hosted n8n & LangGraph automations in private VPCs.\n2. StackStudio (Product Atelier): 21-day AI product sprints, stateful supervisor networks, private LoRA calibration.\n3. AdvisoryCloud (Architectural Boardroom): Embedded ML squads, repo security vetting, local MLOps observability.',
      'Architecture',
      JSON.stringify(['AgenticFlow', 'StackStudio', 'AdvisoryCloud']),
      now
    );
  }

  // Seed initial local Dispatches if empty
  const dispatchCount = (db.prepare('SELECT COUNT(*) as c FROM dispatches').get() as { c: number }).c;
  if (dispatchCount === 0) {
    const insertDispatch = db.prepare(
      'INSERT INTO dispatches (id, sender, recipient, subject, preview, body, direction, tag, unread, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insertDispatch.run(
      'disp-boot-01',
      'Korban (קָרְבָּן) · Chief Orchestrator',
      'Operator (Sovereign Vault)',
      'ONVI Sovereign Engine Activated — Zero-Telemetry Fortress Online',
      'All 12 autonomous agents, local SQLite WAL memory, SSRF firewall, and local LLM adapter are initialized and awaiting directives.',
      'Sovereign Engine Initialization Report:\n\n1. Multi-Agent Core: Korban, ScoutAgent, ArchitectAgent, GatekeeperAgent, DispatcherAgent + 7 specialized system nodes are online.\n2. Security Posture: Zero external telemetry, strict CSP, scrypt + HMAC Bearer auth, and full DNS/CIDR SSRF guard verified.\n3. Local AI Base: Configured for local OpenAI-compatible inference (Ollama / vLLM / llama.cpp) with built-in deterministic sovereign synthesis fallback.\n\nUse KOMMANDRA Workstation or Command Centre to launch pipelines, inspect URLs, run local council reviews, or toggle autonomous background cycles.',
      'inbound',
      'Engine Boot',
      1,
      now
    );
    insertDispatch.run(
      'disp-sec-02',
      'Moat-Sentinel · Security Auditor',
      'Operator (Sovereign Vault)',
      'Third-Party Reliance Stripped & Verified',
      'External cloud LLM SDKs, analytics trackers, SaaS webhooks, and CDN fonts have been completely excised.',
      'Security Audit Summary:\n- Cloud LLM providers (OpenAI, Anthropic, Gemini, Grok, DeepSeek): BLOCKED at Local LLM Isolation Guard.\n- External tracking / call-home / third-party scripts: ZERO.\n- Persistence: Local SQLite WAL file (data/onvi_sovereign.db) with parameterized statements.\n- ScoutAgent Egress: Strictly filtered through DNS + IPv4/IPv6 CIDR SSRF validator with manual redirect blocking and 6s timeout.',
      'inbound',
      'Security Audit',
      1,
      now
    );
  }

  // Seed initial Events if empty
  const eventCount = (db.prepare('SELECT COUNT(*) as c FROM events').get() as { c: number }).c;
  if (eventCount === 0) {
    const insertEvent = db.prepare(
      'INSERT INTO events (id, type, source, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertEvent.run(
      'evt-init-1',
      'system',
      'ONVI Sovereign Core',
      'Initialized local SQLite WAL store, 12-agent hierarchy, and 3 sovereign system enclaves.',
      'success',
      now
    );
    insertEvent.run(
      'evt-init-2',
      'security',
      'Moat-Sentinel',
      'Zero-telemetry fortress headers, SSRF firewall, and local-only LLM isolation boundary armed.',
      'success',
      now
    );
    insertEvent.run(
      'evt-init-3',
      'agent_task',
      'Korban (קָרְבָּן)',
      'Autonomous orchestrator ready. 3 queued engineering tasks available for live execution.',
      'info',
      now
    );
  }
}
