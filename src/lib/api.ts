import type {
  ChatMessage,
  CouncilSession,
  EngineRuntimeState,
  LocalLlmProbeResult,
  LocalLlmSettings,
  MemoryRecord,
  OnviFullState,
  PipelineRun,
  ScoutReport,
} from '../types/onvi';

// Session token is held strictly in JS memory (never persisted in localStorage or sessionStorage)
let memoryBearerToken: string | null = null;

export function setSessionToken(token: string | null): void {
  memoryBearerToken = token;
}

export function getSessionToken(): string | null {
  return memoryBearerToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (memoryBearerToken) {
    headers.Authorization = `Bearer ${memoryBearerToken}`;
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getAuthStatus: () => request<{ needsClaim: boolean; configuredViaEnv: boolean }>('/api/auth/status'),

  claimVault: (passphrase: string) =>
    request<{ token: string; expiresAt: number; role: string }>('/api/auth/claim', {
      method: 'POST',
      body: JSON.stringify({ passphrase }),
    }),

  login: (passphrase: string) =>
    request<{ token: string; expiresAt: number; role: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ passphrase }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getStreamTicket: () => request<{ ticket: string }>('/api/stream-ticket', { method: 'POST' }),

  getFullState: () => request<OnviFullState>('/api/state'),

  runCycle: () =>
    request<{ executedTask: unknown; skipped?: boolean; state: EngineRuntimeState }>('/api/engine/cycle', {
      method: 'POST',
    }),

  updateAutopilot: (enabled: boolean, intervalSec: number) =>
    request<{ engine: EngineRuntimeState }>('/api/engine/autopilot', {
      method: 'POST',
      body: JSON.stringify({ enabled, intervalSec }),
    }),

  probeLocalLlm: () => request<LocalLlmProbeResult>('/api/settings/llm/probe'),

  updateLocalLlm: (baseUrl: string, model: string) =>
    request<{ llmConfig: LocalLlmSettings }>('/api/settings/llm', {
      method: 'POST',
      body: JSON.stringify({ baseUrl, model }),
    }),

  getAgentMessages: (agentId: string) =>
    request<{ messages: ChatMessage[] }>(`/api/agents/${encodeURIComponent(agentId)}/messages`),

  sendAgentChat: (agentId: string, message: string, mode: 'chat' | 'agent' = 'chat') =>
    request<{ reply: ChatMessage }>('/api/agents/chat', {
      method: 'POST',
      body: JSON.stringify({ agentId, message, mode }),
    }),

  spawnAgent: (payload: {
    name: string;
    role: string;
    badgeTitle: string;
    description: string;
    systemId: string;
    tags: string;
  }) => request<{ id: string; name: string }>('/api/agents', { method: 'POST', body: JSON.stringify(payload) }),

  spawnSystem: (payload: {
    name: string;
    domain: string;
    archetype: string;
    tagline: string;
    leadAgent: string;
    architectureSummary: string;
  }) => request<{ id: string; containerId: string }>('/api/systems', { method: 'POST', body: JSON.stringify(payload) }),

  spawnProject: (payload: {
    systemId: string;
    name: string;
    description: string;
    architectureStack: string;
    managerName: string;
  }) => request<{ id: string; taskIds: string[] }>('/api/projects', { method: 'POST', body: JSON.stringify(payload) }),

  createTask: (payload: {
    projectId?: string;
    title: string;
    description: string;
    priority: string;
    assignedAgent: string;
  }) => request<{ id: string }>('/api/tasks', { method: 'POST', body: JSON.stringify(payload) }),

  executeTask: (taskId: string) =>
    request<{
      result: {
        taskId: string;
        title: string;
        assignedAgent: string;
        provider: string;
        summary: string;
        deliverables: Array<{ title: string; content: string }>;
        codeSnippets: Array<{ filename: string; language: string; code: string }>;
        completedAt: string;
      };
    }>(`/api/tasks/${encodeURIComponent(taskId)}/execute`, { method: 'POST' }),

  runPipeline: (payload: { targetUrl: string; systemId: string; objective: string }) =>
    request<{ pipeline: PipelineRun }>('/api/pipelines/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  inspectUrl: (targetUrl: string) =>
    request<{ report: ScoutReport }>('/api/scout/inspect', {
      method: 'POST',
      body: JSON.stringify({ targetUrl }),
    }),

  testSsrfRule: (url: string) =>
    request<{ verdict: { safe: boolean; normalizedUrl?: string; hostname?: string; resolvedIps?: string[]; reason?: string } }>(
      '/api/security/test-ssrf',
      { method: 'POST', body: JSON.stringify({ url }) }
    ),

  runCouncil: (proposal: string, urgency: string) =>
    request<{ session: CouncilSession }>('/api/council/triage', {
      method: 'POST',
      body: JSON.stringify({ proposal, urgency }),
    }),

  recycleScrap: (rawText: string, systemId: string) =>
    request<{
      gems: Array<{
        id: string;
        title: string;
        moduleType: string;
        assignedAgent: string;
        priority: string;
        summary: string;
      }>;
      systemId: string;
      analyzedChars: number;
    }>('/api/scrap/recycle', {
      method: 'POST',
      body: JSON.stringify({ rawText, systemId }),
    }),

  searchMemory: (q: string, topK = 10) =>
    request<{ memories: MemoryRecord[] }>(`/api/memory/search?q=${encodeURIComponent(q)}&topK=${topK}`),

  addMemory: (payload: { agentId: string; topic: string; content: string; tags: string[] }) =>
    request<{ record: MemoryRecord }>('/api/memory', { method: 'POST', body: JSON.stringify(payload) }),

  createNote: (payload: { title: string; content: string; category: string; tags: string[] }) =>
    request<{ id: string }>('/api/notes', { method: 'POST', body: JSON.stringify(payload) }),

  deleteNote: (id: string) => request<{ ok: boolean }>(`/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  sendDispatch: (payload: { recipient: string; subject: string; body: string }) =>
    request<{ id: string }>('/api/dispatches', { method: 'POST', body: JSON.stringify(payload) }),

  markDispatchRead: (id: string) =>
    request<{ ok: boolean }>(`/api/dispatches/${encodeURIComponent(id)}/read`, { method: 'POST' }),

  downloadSnapshot: async () => {
    const res = await fetch('/api/export/snapshot', {
      headers: memoryBearerToken ? { Authorization: `Bearer ${memoryBearerToken}` } : {},
    });
    if (!res.ok) throw new Error('Snapshot export failed.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `onvi-sovereign-snapshot-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
