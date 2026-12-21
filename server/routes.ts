import crypto from 'node:crypto';
import express from 'express';
import { db, getConfig, setConfig } from './database.ts';
import { commBus } from './engine/commBus.ts';
import { getLocalLlmSettings, probeLocalLlm } from './engine/localLlm.ts';
import {
  executeTaskAutonomously,
  getEngineRuntimeState,
  recycleScrapInput,
  runAgentChat,
  runAutonomousCycle,
  runAutonomousPipeline,
  runLocalCouncil,
  runScoutInspector,
  updateAutopilotConfig,
} from './engine/orchestrator.ts';
import { queryMemory, storeMemory } from './engine/vectorMemory.ts';
import {
  consumeStreamTicket,
  createRateLimiter,
  hashPassphrase,
  issueSessionToken,
  issueStreamTicket,
  requireAuth,
  revokeSessionToken,
  sanitizeText,
  validateLocalLlmEndpoint,
  validateSafeExternalUrl,
  verifyConstantTimeString,
  verifyPassphrase,
  type AuthenticatedRequest,
} from './security.ts';

export const apiRouter = express.Router();

const authLimiter = createRateLimiter(20, 60_000);
const apiLimiter = createRateLimiter(180, 60_000);

function getVaultAuthState() {
  const envPass = process.env.ONVI_ADMIN_PASSWORD?.trim();
  const storedHash = getConfig('admin_passphrase_hash');
  return {
    configuredViaEnv: Boolean(envPass),
    claimedInDb: Boolean(storedHash),
    needsClaim: !envPass && !storedHash,
  };
}

// Public health probe (zero sensitive data)
apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    suite: 'ONVI — KOMMANDRA Sovereign Engine',
    zeroTelemetry: true,
    timestamp: new Date().toISOString(),
  });
});

// Auth status check
apiRouter.get('/auth/status', authLimiter, (_req, res) => {
  const state = getVaultAuthState();
  res.json({
    needsClaim: state.needsClaim,
    configuredViaEnv: state.configuredViaEnv,
  });
});

// First-run Vault Claim (locks permanently once claimed or when ONVI_ADMIN_PASSWORD env var is set)
apiRouter.post('/auth/claim', authLimiter, (req, res) => {
  const state = getVaultAuthState();
  if (!state.needsClaim) {
    res.status(409).json({ error: 'Sovereign Vault is already claimed. Sign in with your passphrase.' });
    return;
  }
  const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';
  if (passphrase.length < 8 || passphrase.length > 128) {
    res.status(400).json({ error: 'Passphrase must be between 8 and 128 characters.' });
    return;
  }

  const hashed = hashPassphrase(passphrase);
  setConfig('admin_passphrase_hash', hashed);
  const { token, expiresAt } = issueSessionToken('sovereign-operator');
  commBus.emitEvent('security', 'Moat-Sentinel', 'Sovereign Vault passphrase claimed and hashed with scrypt.', 'success');
  res.json({ token, expiresAt, role: 'operator' });
});

// Sign In
apiRouter.post('/auth/login', authLimiter, (req, res) => {
  const state = getVaultAuthState();
  if (state.needsClaim) {
    res.status(400).json({ error: 'Vault not yet claimed. Complete initial vault setup first.' });
    return;
  }
  const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';
  if (!passphrase) {
    res.status(400).json({ error: 'Passphrase is required.' });
    return;
  }

  const envPass = process.env.ONVI_ADMIN_PASSWORD?.trim();
  let valid = false;
  if (envPass) {
    valid = verifyConstantTimeString(passphrase, envPass);
  } else {
    const storedHash = getConfig('admin_passphrase_hash');
    if (storedHash) {
      valid = verifyPassphrase(passphrase, storedHash);
    }
  }

  if (!valid) {
    commBus.emitEvent('security', 'Moat-Sentinel', 'Failed vault unlock attempt blocked.', 'warning');
    res.status(401).json({ error: 'Invalid vault passphrase.' });
    return;
  }

  const { token, expiresAt } = issueSessionToken('sovereign-operator');
  commBus.emitEvent('security', 'Moat-Sentinel', 'Operator unlocked Sovereign Vault (HMAC Bearer session issued).', 'success');
  res.json({ token, expiresAt, role: 'operator' });
});

// Sign Out
apiRouter.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.slice(7).trim();
  revokeSessionToken(token);
  commBus.emitEvent('security', 'Moat-Sentinel', 'Operator locked Sovereign Vault and revoked session token.', 'info');
  res.json({ ok: true });
});

// Authenticated SSE stream endpoint (uses single-use ticket from POST /api/stream-ticket)
apiRouter.get('/stream', (req, res) => {
  const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
  const verified = consumeStreamTicket(ticket);
  if (!verified) {
    res.status(401).json({ error: 'Invalid or expired stream ticket.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, sub: verified.sub })}\n\n`);
  commBus.addSseClient(res);

  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 20_000);

  req.on('close', () => clearInterval(keepAlive));
});

// All routes below require valid Bearer authentication
apiRouter.use(apiLimiter, requireAuth);

apiRouter.post('/stream-ticket', (req: AuthenticatedRequest, res) => {
  const ticket = issueStreamTicket(req.session?.sub || 'sovereign-operator');
  res.json({ ticket });
});

// Hydrate complete ONVI Sovereign state
apiRouter.get('/state', (_req, res) => {
  const agents = (db.prepare('SELECT * FROM agents ORDER BY created_at ASC').all() as Array<Record<string, unknown>>).map(
    (a) => ({
      id: a.id,
      name: a.name,
      avatarChar: a.avatar_char,
      avatarBg: a.avatar_bg,
      role: a.role,
      badgeTitle: a.badge_title,
      systemId: a.system_id,
      currentTask: a.current_task,
      tags: JSON.parse(String(a.tags_json || '[]')),
      performanceScore: Number(a.performance_score),
      tasksCompleted: Number(a.tasks_completed),
      status: a.status,
      description: a.description,
      capabilities: JSON.parse(String(a.capabilities_json || '[]')),
      systemPrompt: a.system_prompt,
      createdAt: a.created_at,
    })
  );

  const systems = (
    db.prepare('SELECT * FROM sovereign_systems ORDER BY created_at ASC').all() as Array<Record<string, unknown>>
  ).map((s) => ({
    id: s.id,
    name: s.name,
    domain: s.domain,
    archetype: s.archetype,
    tagline: s.tagline,
    leadAgent: s.lead_agent,
    status: s.status,
    containerId: s.container_id,
    architectureSummary: s.architecture_summary,
    coreModules: JSON.parse(String(s.core_modules_json || '[]')),
    governanceTerms: s.governance_terms,
    createdAt: s.created_at,
  }));

  const projects = (db.prepare('SELECT * FROM projects ORDER BY created_at DESC').all() as Array<Record<string, unknown>>).map(
    (p) => ({
      id: p.id,
      systemId: p.system_id,
      systemName: p.system_name,
      name: p.name,
      description: p.description,
      architectureStack: p.architecture_stack,
      repoPath: p.repo_path,
      status: p.status,
      managerName: p.manager_name,
      squad: JSON.parse(String(p.squad_json || '{}')),
      milestones: JSON.parse(String(p.milestones_json || '[]')),
      lastSnapshot: p.last_snapshot,
      createdAt: p.created_at,
    })
  );

  const tasks = (db.prepare('SELECT * FROM tasks ORDER BY created_at DESC').all() as Array<Record<string, unknown>>).map(
    (t) => ({
      id: t.id,
      projectId: t.project_id,
      projectName: t.project_name,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      assignedAgent: t.assigned_agent,
      assignedRole: t.assigned_role,
      resultSummary: t.result_summary || undefined,
      deliverables: t.deliverables_json ? JSON.parse(String(t.deliverables_json)) : undefined,
      codeSnippets: t.code_snippets_json ? JSON.parse(String(t.code_snippets_json)) : undefined,
      createdAt: t.created_at,
      completedAt: t.completed_at || undefined,
    })
  );

  const pipelines = (
    db.prepare('SELECT * FROM pipeline_runs ORDER BY created_at DESC LIMIT 30').all() as Array<Record<string, unknown>>
  ).map((p) => ({
    id: p.id,
    targetUrl: p.target_url,
    systemId: p.system_id,
    objective: p.objective,
    status: p.status,
    decision: p.decision,
    qualificationScore: Number(p.qualification_score),
    qualificationToken: p.qualification_token,
    scout: JSON.parse(String(p.scout_json)),
    architect: JSON.parse(String(p.architect_json)),
    gatekeeper: JSON.parse(String(p.gatekeeper_json)),
    dispatcher: JSON.parse(String(p.dispatcher_json)),
    llmProvider: p.llm_provider,
    createdAt: p.created_at,
  }));

  const events = (
    db.prepare('SELECT id, type, source, message, status, created_at FROM events ORDER BY created_at DESC LIMIT 80').all() as Array<
      Record<string, unknown>
    >
  ).map((e) => ({
    id: e.id,
    type: e.type,
    source: e.source,
    message: e.message,
    status: e.status,
    createdAt: e.created_at,
  }));

  const notes = (db.prepare('SELECT * FROM notes ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>).map(
    (n) => ({
      id: n.id,
      title: n.title,
      content: n.content,
      category: n.category,
      tags: JSON.parse(String(n.tags_json || '[]')),
      updatedAt: n.updated_at,
    })
  );

  const dispatches = (
    db.prepare('SELECT * FROM dispatches ORDER BY created_at DESC LIMIT 50').all() as Array<Record<string, unknown>>
  ).map((d) => ({
    id: d.id,
    sender: d.sender,
    recipient: d.recipient,
    subject: d.subject,
    preview: d.preview,
    body: d.body,
    direction: d.direction,
    tag: d.tag,
    unread: Boolean(d.unread),
    createdAt: d.created_at,
  }));

  const councilSessions = (
    db.prepare('SELECT * FROM council_sessions ORDER BY created_at DESC LIMIT 20').all() as Array<Record<string, unknown>>
  ).map((c) => ({
    id: c.id,
    proposal: c.proposal,
    urgency: c.urgency,
    verdict: c.verdict,
    consensusScore: Number(c.consensus_score),
    perspectives: JSON.parse(String(c.perspectives_json || '[]')),
    actionPlan: JSON.parse(String(c.action_plan_json || '[]')),
    llmProvider: c.llm_provider,
    createdAt: c.created_at,
  }));

  const memories = queryMemory('', 30);

  res.json({
    engine: getEngineRuntimeState(),
    llmConfig: getLocalLlmSettings(),
    agents,
    systems,
    projects,
    tasks,
    pipelines,
    events,
    notes,
    dispatches,
    councilSessions,
    memories,
  });
});

// Engine Controls
apiRouter.post('/engine/cycle', async (_req, res) => {
  try {
    const result = await runAutonomousCycle('manual');
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Cycle execution failed.' });
  }
});

apiRouter.post('/engine/autopilot', (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  const intervalSec = Number(req.body?.intervalSec || 45);
  const state = updateAutopilotConfig(enabled, intervalSec);
  res.json({ engine: state });
});

// Local LLM Config & Probe
apiRouter.get('/settings/llm/probe', async (_req, res) => {
  const probe = await probeLocalLlm();
  res.json(probe);
});

apiRouter.post('/settings/llm', (req, res) => {
  const baseUrl = sanitizeText(req.body?.baseUrl, 512);
  const model = sanitizeText(req.body?.model, 128);
  if (!model) {
    res.status(400).json({ error: 'Model name is required.' });
    return;
  }
  const check = validateLocalLlmEndpoint(baseUrl);
  if (!check.valid || !check.normalizedUrl) {
    res.status(400).json({ error: check.reason || 'Endpoint rejected by Local LLM Isolation Guard.' });
    return;
  }
  setConfig('local_llm_base_url', check.normalizedUrl);
  setConfig('local_llm_model', model);
  commBus.emitEvent('security', 'Moat-Sentinel', `Updated private local LLM endpoint to ${check.normalizedUrl} (${model}).`, 'success');
  res.json({ llmConfig: getLocalLlmSettings() });
});

// Agents: Chat, History, Spawn
apiRouter.get('/agents/:id/messages', (req, res) => {
  const id = sanitizeText(req.params.id, 128);
  const rows = db
    .prepare('SELECT id, channel, sender_role, sender_name, content, model_label, created_at FROM agent_messages WHERE channel = ? ORDER BY created_at ASC LIMIT 100')
    .all(id) as Array<Record<string, unknown>>;
  res.json({
    messages: rows.map((r) => ({
      id: r.id,
      channel: r.channel,
      role: r.sender_role,
      senderName: r.sender_name,
      content: r.content,
      modelLabel: r.model_label,
      createdAt: r.created_at,
    })),
  });
});

apiRouter.post('/agents/chat', async (req, res) => {
  try {
    const agentId = sanitizeText(req.body?.agentId || 'agent-korban', 128);
    const message = sanitizeText(req.body?.message, 4000);
    const mode = req.body?.mode === 'agent' ? 'agent' : 'chat';
    if (!message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }
    const reply = await runAgentChat({ agentId, message, mode });
    res.json({ reply });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Agent chat failed.' });
  }
});

apiRouter.post('/agents', (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const role = ['ceo', 'core', 'system', 'project', 'worker'].includes(req.body?.role) ? req.body.role : 'worker';
  const badgeTitle = sanitizeText(req.body?.badgeTitle || 'Autonomous Specialist Node', 100);
  const description = sanitizeText(req.body?.description || 'Specialized zero-telemetry autonomous node.', 400);
  const systemId = sanitizeText(req.body?.systemId || 'sys-agenticflow', 64);
  const rawTags = typeof req.body?.tags === 'string' ? req.body.tags.split(',').map((t: string) => sanitizeText(t, 32)).filter(Boolean) : ['Autonomous', 'Zero-Trust'];

  if (!name) {
    res.status(400).json({ error: 'Agent name is required.' });
    return;
  }

  const id = `agent-${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();
  const avatarBg =
    role === 'ceo'
      ? 'bg-gradient-to-tr from-pink-500 to-rose-400'
      : role === 'core'
        ? 'bg-indigo-600'
        : role === 'system'
          ? 'bg-blue-600'
          : role === 'project'
            ? 'bg-cyan-600'
            : 'bg-slate-800';

  db.prepare(
    `INSERT INTO agents (
      id, name, avatar_char, avatar_bg, role, badge_title, system_id, current_task,
      tags_json, performance_score, tasks_completed, status, description,
      capabilities_json, system_prompt, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    name,
    name.charAt(0).toUpperCase(),
    avatarBg,
    role,
    badgeTitle,
    systemId,
    'Initialized and monitoring ONVI autonomous task bus',
    JSON.stringify(rawTags.length ? rawTags : ['Autonomous']),
    95,
    0,
    'Active',
    description,
    JSON.stringify([{ name: badgeTitle, description, confidence: 95 }]),
    `You are ${name} (${badgeTitle}) inside ONVI Sovereign Suite. Operate locally with zero external telemetry.`,
    now
  );

  commBus.emitEvent('agent_task', 'Korban (קָרְבָּן)', `Spawned autonomous agent "${name}" (${badgeTitle}).`, 'success');
  commBus.broadcast('state_changed', { reason: 'agent_spawned', id });
  res.status(201).json({ id, name });
});

// Systems / Enclaves
apiRouter.post('/systems', (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const domain = sanitizeText(req.body?.domain || 'enclave.internal', 120);
  const archetype = sanitizeText(req.body?.archetype || 'Sovereign Enclave', 80);
  const tagline = sanitizeText(req.body?.tagline || 'Isolated zero-telemetry autonomous operations enclave.', 240);
  const leadAgent = sanitizeText(req.body?.leadAgent || 'Korban (קָרְבָּן)', 80);
  const architectureSummary = sanitizeText(
    req.body?.architectureSummary || 'Containerized local SQLite + private Ollama/vLLM agent mesh.',
    500
  );

  if (!name) {
    res.status(400).json({ error: 'System name is required.' });
    return;
  }

  const id = `sys-${crypto.randomBytes(4).toString('hex')}`;
  const containerId = `enclave-${name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10)}-${crypto.randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO sovereign_systems (
      id, name, domain, archetype, tagline, lead_agent, status, container_id,
      architecture_summary, core_modules_json, governance_terms, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?, ?)`
  ).run(
    id,
    name,
    domain,
    archetype,
    tagline,
    leadAgent,
    containerId,
    architectureSummary,
    JSON.stringify([
      { code: '01', name: 'Isolated Autonomous Runtime', scope: architectureSummary },
      { code: '02', name: 'Local Vector Memory Mesh', scope: 'Private 128-dim semantic recall with zero external egress.' },
    ]),
    'BYOK Architecture · Zero Third-Party Telemetry · Local Private Weights Only',
    now
  );

  commBus.emitEvent('system', leadAgent, `Provisioned sovereign system enclave "${name}" (${containerId}).`, 'success');
  commBus.broadcast('state_changed', { reason: 'system_created', id });
  res.status(201).json({ id, containerId });
});

// Projects & Auto Task Decomposition
apiRouter.post('/projects', (req, res) => {
  const systemId = sanitizeText(req.body?.systemId || 'sys-agenticflow', 64);
  const name = sanitizeText(req.body?.name, 100);
  const description = sanitizeText(req.body?.description || 'Autonomous zero-telemetry engineering build.', 1000);
  const architectureStack = sanitizeText(req.body?.architectureStack || 'TypeScript · Docker · Local Ollama · SQLite WAL', 200);
  const managerName = sanitizeText(req.body?.managerName || 'Orion', 64);

  if (!name) {
    res.status(400).json({ error: 'Project name is required.' });
    return;
  }

  const sysRow = db.prepare('SELECT id, name FROM sovereign_systems WHERE id = ?').get(systemId) as
    | { id: string; name: string }
    | undefined;
  const resolvedSysId = sysRow?.id || 'sys-agenticflow';
  const resolvedSysName = sysRow?.name || 'AgenticFlow';

  const id = `proj-${crypto.randomBytes(4).toString('hex')}`;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO projects (
      id, system_id, system_name, name, description, architecture_stack, repo_path,
      status, manager_name, squad_json, milestones_json, last_snapshot, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'development', ?, ?, ?, ?, ?)`
  ).run(
    id,
    resolvedSysId,
    resolvedSysName,
    name,
    description,
    architectureStack,
    `/srv/onvi/${slug}`,
    managerName,
    JSON.stringify({
      lead: managerName,
      scout: 'ScoutAgent (Recon-01)',
      architect: 'ArchitectAgent (Blueprint-02)',
      security: 'Moat-Sentinel',
      archivist: 'Titan',
    }),
    JSON.stringify([
      { stage: 'Threat Model & Zero-Telemetry Spec', status: 'active', lead: 'Moat-Sentinel' },
      { stage: 'Core Local Engine Implementation', status: 'queued', lead: 'ArchitectAgent (Blueprint-02)' },
      { stage: 'Container Hardening & Snapshot', status: 'queued', lead: 'Titan' },
    ]),
    now,
    now
  );

  // Automatically decompose into 2 executable autonomous tasks
  const t1 = `task-${crypto.randomBytes(4).toString('hex')}`;
  const t2 = `task-${crypto.randomBytes(4).toString('hex')}`;
  const insertTask = db.prepare(
    `INSERT INTO tasks (id, project_id, project_name, title, description, status, priority, assigned_agent, assigned_role, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
  );
  insertTask.run(
    t1,
    id,
    name,
    `Synthesize Zero-Telemetry Architecture for ${name}`,
    description,
    'critical',
    'ArchitectAgent (Blueprint-02)',
    'Local LLM System & Code Synthesizer',
    now
  );
  insertTask.run(
    t2,
    id,
    name,
    `Security & SSRF Gate Audit for ${name}`,
    `Verify zero third-party telemetry, input validation, and non-root container constraints for ${name}.`,
    'high',
    'Moat-Sentinel',
    'Zero-Trust Security & Council Chair',
    now
  );

  commBus.emitEvent('agent_task', managerName, `Spawned project "${name}" under ${resolvedSysName} with 2 autonomous tasks.`, 'success');
  commBus.broadcast('state_changed', { reason: 'project_created', id });
  res.status(201).json({ id, taskIds: [t1, t2] });
});

// Tasks: Create & Execute
apiRouter.post('/tasks', (req, res) => {
  const projectId = sanitizeText(req.body?.projectId, 64);
  const title = sanitizeText(req.body?.title, 160);
  const description = sanitizeText(req.body?.description || title, 2000);
  const priority = ['critical', 'high', 'medium', 'low'].includes(req.body?.priority) ? req.body.priority : 'high';
  const assignedAgent = sanitizeText(req.body?.assignedAgent || 'ArchitectAgent (Blueprint-02)', 80);

  if (!title) {
    res.status(400).json({ error: 'Task title is required.' });
    return;
  }

  const proj =
    (projectId
      ? (db.prepare('SELECT id, name FROM projects WHERE id = ?').get(projectId) as { id: string; name: string } | undefined)
      : undefined) ||
    (db.prepare('SELECT id, name FROM projects LIMIT 1').get() as { id: string; name: string } | undefined);

  const agent = db.prepare('SELECT name, badge_title FROM agents WHERE name = ? OR id = ?').get(assignedAgent, assignedAgent) as
    | { name: string; badge_title: string }
    | undefined;

  const id = `task-${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO tasks (id, project_id, project_name, title, description, status, priority, assigned_agent, assigned_role, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
  ).run(
    id,
    proj?.id || 'proj-sovereign-mesh',
    proj?.name || 'ONVI Core Orchestration Mesh',
    title,
    description,
    priority,
    agent?.name || assignedAgent,
    agent?.badge_title || 'Autonomous Agent',
    now
  );

  commBus.emitEvent('agent_task', agent?.name || assignedAgent, `Queued new autonomous task: "${title}".`, 'info');
  commBus.broadcast('state_changed', { reason: 'task_created', id });
  res.status(201).json({ id });
});

apiRouter.post('/tasks/:id/execute', async (req, res) => {
  try {
    const id = sanitizeText(req.params.id, 64);
    const result = await executeTaskAutonomously(id);
    res.json({ result });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Task execution failed.' });
  }
});

// 4-Stage Autonomous Pipeline
apiRouter.post('/pipelines/run', async (req, res) => {
  try {
    const targetUrl = sanitizeText(req.body?.targetUrl, 1024);
    const systemId = sanitizeText(req.body?.systemId || 'sys-agenticflow', 64);
    const objective = sanitizeText(req.body?.objective, 1000);
    if (!targetUrl) {
      res.status(400).json({ error: 'Target URL is required.' });
      return;
    }
    const pipeline = await runAutonomousPipeline({ targetUrl, systemId, objective });
    res.json({ pipeline });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Pipeline execution failed.' });
  }
});

// Direct ScoutAgent & SSRF Firewall Test
apiRouter.post('/scout/inspect', async (req, res) => {
  const targetUrl = sanitizeText(req.body?.targetUrl, 1024);
  if (!targetUrl) {
    res.status(400).json({ error: 'Target URL is required.' });
    return;
  }
  const report = await runScoutInspector(targetUrl);
  res.json({ report });
});

apiRouter.post('/security/test-ssrf', async (req, res) => {
  const url = sanitizeText(req.body?.url, 1024);
  const verdict = await validateSafeExternalUrl(url);
  res.json({ verdict });
});

// Local Multi-Persona Sovereign Council
apiRouter.post('/council/triage', async (req, res) => {
  try {
    const proposal = sanitizeText(req.body?.proposal, 2000);
    const urgency = sanitizeText(req.body?.urgency || 'high', 32);
    if (!proposal) {
      res.status(400).json({ error: 'Proposal text is required.' });
      return;
    }
    const session = await runLocalCouncil({ proposal, urgency });
    res.json({ session });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Council deliberation failed.' });
  }
});

// Scrap Miner / Code Recycler
apiRouter.post('/scrap/recycle', async (req, res) => {
  try {
    const rawText = sanitizeText(req.body?.rawText, 12000);
    const systemId = sanitizeText(req.body?.systemId || 'sys-stackstudio', 64);
    const result = await recycleScrapInput({ rawText, systemId });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Scrap analysis failed.' });
  }
});

// Vector Memory Search & Store
apiRouter.get('/memory/search', (req, res) => {
  const q = sanitizeText(req.query.q, 500);
  const topK = Math.min(25, Math.max(1, Number(req.query.topK || 8)));
  res.json({ memories: queryMemory(q, topK) });
});

apiRouter.post('/memory', (req, res) => {
  const agentId = sanitizeText(req.body?.agentId || 'agent-korban', 64);
  const topic = sanitizeText(req.body?.topic, 140);
  const content = sanitizeText(req.body?.content, 4000);
  const tags = Array.isArray(req.body?.tags)
    ? req.body.tags.map((t: unknown) => sanitizeText(t, 32)).filter(Boolean)
    : ['manual'];
  if (!topic || !content) {
    res.status(400).json({ error: 'Topic and content are required.' });
    return;
  }
  const record = storeMemory(agentId, topic, content, tags);
  commBus.broadcast('state_changed', { reason: 'memory_added', id: record.id });
  res.status(201).json({ record });
});

// Sovereign Notes CRUD
apiRouter.post('/notes', (req, res) => {
  const title = sanitizeText(req.body?.title, 140);
  const content = sanitizeText(req.body?.content, 10000);
  const category = sanitizeText(req.body?.category || 'Architecture', 48);
  const tags = Array.isArray(req.body?.tags)
    ? req.body.tags.map((t: unknown) => sanitizeText(t, 32)).filter(Boolean)
    : ['Sovereign'];
  if (!title) {
    res.status(400).json({ error: 'Note title is required.' });
    return;
  }
  const id = `note-${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();
  db.prepare('INSERT INTO notes (id, title, content, category, tags_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    title,
    content,
    category,
    JSON.stringify(tags),
    now
  );
  res.status(201).json({ id, title, content, category, tags, updatedAt: now });
});

apiRouter.delete('/notes/:id', (req, res) => {
  const id = sanitizeText(req.params.id, 64);
  db.prepare('DELETE FROM notes WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Local Zero-Telemetry Dispatches (Internal Comms)
apiRouter.post('/dispatches', (req, res) => {
  const recipient = sanitizeText(req.body?.recipient || 'Korban (קָרְבָּן)', 120);
  const subject = sanitizeText(req.body?.subject, 160);
  const body = sanitizeText(req.body?.body, 5000);
  if (!subject || !body) {
    res.status(400).json({ error: 'Subject and message body are required.' });
    return;
  }
  const id = `disp-${crypto.randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO dispatches (id, sender, recipient, subject, preview, body, direction, tag, unread, created_at)
     VALUES (?, 'Operator (Sovereign Vault)', ?, ?, ?, ?, 'outbound', 'Operator Directive', 0, ?)`
  ).run(id, recipient, subject, body.slice(0, 140), body, now);

  commBus.emitEvent('system', 'DispatcherAgent (Relay-04)', `Internal directive dispatched to ${recipient}: "${subject}"`, 'info');
  res.status(201).json({ id });
});

apiRouter.post('/dispatches/:id/read', (req, res) => {
  const id = sanitizeText(req.params.id, 64);
  db.prepare('UPDATE dispatches SET unread = 0 WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Sovereign Local Snapshot Export (Zero external cloud backup)
apiRouter.get('/export/snapshot', (_req, res) => {
  const snapshot = {
    exportedAt: new Date().toISOString(),
    suite: 'ONVI — KOMMANDRA Sovereign Engine',
    zeroTelemetry: true,
    systems: db.prepare('SELECT * FROM sovereign_systems').all(),
    agents: db.prepare('SELECT * FROM agents').all(),
    projects: db.prepare('SELECT * FROM projects').all(),
    tasks: db.prepare('SELECT * FROM tasks').all(),
    pipelines: db.prepare('SELECT * FROM pipeline_runs').all(),
    notes: db.prepare('SELECT * FROM notes').all(),
    councilSessions: db.prepare('SELECT * FROM council_sessions').all(),
    memoryCount: (db.prepare('SELECT COUNT(*) as c FROM agent_memory').get() as { c: number }).c,
  };
  commBus.emitEvent('snapshot', 'Titan', 'Generated verified offline JSON sovereign snapshot.', 'success');
  res.setHeader('Content-Disposition', `attachment; filename="onvi-sovereign-snapshot-${Date.now()}.json"`);
  res.json(snapshot);
});
