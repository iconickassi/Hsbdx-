export interface AgentCapability {
  name: string;
  description: string;
  confidence: number;
}

export interface SovereignAgent {
  id: string;
  name: string;
  avatarChar: string;
  avatarBg: string;
  role: 'ceo' | 'core' | 'system' | 'project' | 'worker';
  badgeTitle: string;
  systemId: string | null;
  currentTask: string;
  tags: string[];
  performanceScore: number;
  tasksCompleted: number;
  status: 'Active' | 'Idle' | 'Busy';
  description: string;
  capabilities: AgentCapability[];
  systemPrompt: string;
  createdAt: string;
}

export interface SystemCoreModule {
  code: string;
  name: string;
  scope: string;
}

export interface SovereignSystem {
  id: string;
  name: string;
  domain: string;
  archetype: string;
  tagline: string;
  leadAgent: string;
  status: string;
  containerId: string;
  architectureSummary: string;
  coreModules: SystemCoreModule[];
  governanceTerms: string;
  createdAt: string;
}

export interface ProjectMilestone {
  stage: string;
  status: 'completed' | 'active' | 'queued';
  lead: string;
}

export interface SovereignProject {
  id: string;
  systemId: string;
  systemName: string;
  name: string;
  description: string;
  architectureStack: string;
  repoPath: string;
  status: string;
  managerName: string;
  squad: Record<string, string>;
  milestones: ProjectMilestone[];
  lastSnapshot: string;
  createdAt: string;
}

export interface TaskDeliverable {
  title: string;
  content: string;
}

export interface TaskCodeSnippet {
  filename: string;
  language: string;
  code: string;
}

export interface SovereignTask {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string;
  status: 'pending' | 'in-progress' | 'completed' | 'blocked';
  priority: 'critical' | 'high' | 'medium' | 'low';
  assignedAgent: string;
  assignedRole: string;
  resultSummary?: string;
  deliverables?: TaskDeliverable[];
  codeSnippets?: TaskCodeSnippet[];
  createdAt: string;
  completedAt?: string;
}

export interface ScoutReport {
  targetUrl: string;
  safe: boolean;
  blockedReason?: string;
  hostname?: string;
  resolvedIps?: string[];
  httpStatus?: number;
  latencyMs: number;
  title?: string;
  serverHeader?: string;
  securityHeaders: {
    csp: boolean;
    hsts: boolean;
    xFrameOptions: boolean;
    xContentTypeOptions: boolean;
    referrerPolicy: boolean;
  };
  detectedSignals: string[];
  postureScore: number;
  inspectedAt: string;
}

export interface PipelineRun {
  id: string;
  targetUrl: string;
  systemId: string;
  objective: string;
  status: 'completed' | 'blocked';
  decision: 'QUALIFIED' | 'REVIEW' | 'BLOCKED_SSRF';
  qualificationScore: number;
  qualificationToken: string;
  scout: ScoutReport;
  architect: {
    summary: string;
    recommendedSystem: string;
    blueprintSteps: string[];
    dockerSnippet: string;
  };
  gatekeeper: {
    decision: string;
    score: number;
    checks: Array<{ rule: string; passed: boolean; note: string }>;
    token: string;
  };
  dispatcher: {
    dispatchId: string;
    persistedToSqlite: boolean;
    externalRelayUsed: boolean;
    auditHash: string;
  };
  llmProvider: string;
  createdAt: string;
}

export interface SovereignEvent {
  id: string;
  type: string;
  source: string;
  message: string;
  status: 'success' | 'info' | 'warning' | 'error';
  createdAt: string;
}

export interface SovereignNote {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  updatedAt: string;
}

export interface SovereignDispatch {
  id: string;
  sender: string;
  recipient: string;
  subject: string;
  preview: string;
  body: string;
  direction: 'inbound' | 'outbound';
  tag: string;
  unread: boolean;
  createdAt: string;
}

export interface CouncilSession {
  id: string;
  proposal: string;
  urgency: string;
  verdict: string;
  consensusScore: number;
  perspectives: Array<{
    persona: string;
    stance: string;
    confidence: number;
    analysis: string;
  }>;
  actionPlan: string[];
  llmProvider: string;
  createdAt: string;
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

export interface ChatMessage {
  id: string;
  channel: string;
  role: 'user' | 'assistant' | 'system';
  senderName: string;
  content: string;
  modelLabel: string;
  createdAt: string;
}

export interface EngineRuntimeState {
  autopilotEnabled: boolean;
  intervalSec: number;
  cycleCount: number;
  lastCycleAt: string | null;
  running: boolean;
  startedAt: string;
}

export interface LocalLlmSettings {
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
}

export interface LocalLlmProbeResult {
  reachable: boolean;
  baseUrl: string;
  configuredModel: string;
  availableModels: string[];
  latencyMs: number;
  message: string;
}

export interface OnviFullState {
  engine: EngineRuntimeState;
  llmConfig: LocalLlmSettings;
  agents: SovereignAgent[];
  systems: SovereignSystem[];
  projects: SovereignProject[];
  tasks: SovereignTask[];
  pipelines: PipelineRun[];
  events: SovereignEvent[];
  notes: SovereignNote[];
  dispatches: SovereignDispatch[];
  councilSessions: CouncilSession[];
  memories: MemoryRecord[];
}
