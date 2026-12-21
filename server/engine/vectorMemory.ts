import crypto from 'node:crypto';
import { db } from '../database.ts';

const EMBEDDING_DIM = 128;

/**
 * Zero-dependency, zero-telemetry 128-dimensional local semantic vector embedder
 * using signed character trigram + token feature hashing (L2-normalized).
 */
export function computeLocalEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0);
  const cleaned = text.toLowerCase().replace(/[^a-z0-9\s/_.-]+/g, ' ').trim();
  if (!cleaned) return vec;

  const tokens = cleaned.split(/\s+/).filter((t) => t.length >= 2);
  const features: string[] = [];

  for (const token of tokens) {
    features.push(`w:${token}`);
    if (token.length >= 4) {
      for (let i = 0; i <= token.length - 3; i++) {
        features.push(`g:${token.slice(i, i + 3)}`);
      }
    }
  }

  for (const feat of features) {
    const hash = crypto.createHash('sha256').update(feat).digest();
    const bucket = hash.readUInt16BE(0) % EMBEDDING_DIM;
    const sign = (hash[2] & 1) === 0 ? 1 : -1;
    const weight = feat.startsWith('w:') ? 2.0 : 0.75;
    vec[bucket] += sign * weight;
  }

  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < EMBEDDING_DIM; i++) vec[i] = Number((vec[i] / norm).toFixed(5));
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return Number(dot.toFixed(4));
}

export interface MemoryRecord {
  id: string;
  agentId: string;
  topic: string;
  content: string;
  tags: string[];
  score?: number;
  createdAt: string;
}

export function storeMemory(agentId: string, topic: string, content: string, tags: string[] = []): MemoryRecord {
  const id = `mem-${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const embedding = computeLocalEmbedding(`${topic} ${content} ${tags.join(' ')}`);

  db.prepare(
    `INSERT INTO agent_memory (id, agent_id, topic, content, tags_json, embedding_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, agentId, topic, content, JSON.stringify(tags), JSON.stringify(embedding), now);

  return { id, agentId, topic, content, tags, createdAt: now };
}

export function queryMemory(query: string, topK = 5, agentId?: string): MemoryRecord[] {
  const qVec = computeLocalEmbedding(query);
  const rows = agentId
    ? (db
        .prepare('SELECT id, agent_id, topic, content, tags_json, embedding_json, created_at FROM agent_memory WHERE agent_id = ? ORDER BY created_at DESC LIMIT 200')
        .all(agentId) as Array<Record<string, string>>)
    : (db
        .prepare('SELECT id, agent_id, topic, content, tags_json, embedding_json, created_at FROM agent_memory ORDER BY created_at DESC LIMIT 300')
        .all() as Array<Record<string, string>>);

  const scored: MemoryRecord[] = rows.map((row) => {
    let emb: number[] = [];
    let tags: string[] = [];
    try {
      emb = JSON.parse(row.embedding_json) as number[];
      tags = JSON.parse(row.tags_json) as string[];
    } catch {
      // ignore malformed JSON
    }
    const sim = query.trim() ? cosineSimilarity(qVec, emb) : 1;
    return {
      id: row.id,
      agentId: row.agent_id,
      topic: row.topic,
      content: row.content,
      tags,
      score: sim,
      createdAt: row.created_at,
    };
  });

  scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  return scored.slice(0, topK);
}

export function seedInitialMemories(): void {
  const count = (db.prepare('SELECT COUNT(*) as c FROM agent_memory').get() as { c: number }).c;
  if (count > 0) return;

  storeMemory(
    'agent-moat-sentinel',
    'Zero-Telemetry & SSRF Security Invariants',
    'All ScoutAgent probes enforce strict DNS + IPv4/IPv6 CIDR validation blocking RFC1918, loopback, link-local 169.254.169.254, and non-HTTP schemes. No external analytics or cloud LLM APIs are permitted.',
    ['security', 'ssrf', 'zero-telemetry']
  );
  storeMemory(
    'agent-architect',
    'AgenticFlow Self-Hosted VPC Blueprint',
    'AgenticFlow deploys self-hosted n8n + LangGraph state engines inside isolated Docker bridges with SQLite/Postgres WAL persistence and local Ollama/vLLM model endpoints.',
    ['agenticflow', 'docker', 'langgraph', 'n8n']
  );
  storeMemory(
    'agent-aether',
    'StackStudio 21-Day Product Sprint & LoRA Calibration',
    'StackStudio executes 21-day autonomous product sprints using hierarchical supervisor agent meshes and private QLoRA fine-tuning weights kept 100% on client infrastructure.',
    ['stackstudio', 'lora', 'supervisor']
  );
  storeMemory(
    'agent-sovereign-ml',
    'AdvisoryCloud Private Git & MLOps Standards',
    'AdvisoryCloud integrates directly into private repositories with deterministic evaluation harnesses, local latency profiling, and zero outbound code telemetry.',
    ['advisorycloud', 'mlops', 'git']
  );
}
