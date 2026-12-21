import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Bot,
  Check,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Code,
  Copy,
  Cpu,
  Database,
  Download,
  FolderGit2,
  Globe,
  Landmark,
  LayoutGrid,
  Loader2,
  Lock,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  ChatMessage,
  LocalLlmProbeResult,
  OnviFullState,
  PipelineRun,
  ScoutReport,
  SovereignAgent,
  SovereignTask,
} from '../types/onvi';

export type ExecutiveTab =
  | 'command-centre'
  | 'systems'
  | 'projects'
  | 'workforce'
  | 'scrap-miner'
  | 'council'
  | 'scout-ops'
  | 'settings';

interface ExecutiveDashboardProps {
  state: OnviFullState;
  initialTab?: ExecutiveTab;
  sseConnected: boolean;
  onRefreshState: () => Promise<void>;
  onOpenWorkstation: () => void;
  onLogout: () => Promise<void>;
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  state,
  initialTab = 'command-centre',
  sseConnected,
  onRefreshState,
  onOpenWorkstation,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<ExecutiveTab>(initialTab);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Direct Agent / Korban Chat Modal
  const [chatAgent, setChatAgent] = useState<SovereignAgent | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);

  // Spawn Modals
  const [isSpawnSystemOpen, setIsSpawnSystemOpen] = useState(false);
  const [sysName, setSysName] = useState('');
  const [sysDomain, setSysDomain] = useState('');
  const [sysArchetype, setSysArchetype] = useState('');
  const [sysSummary, setSysSummary] = useState('');

  const [isSpawnProjectOpen, setIsSpawnProjectOpen] = useState(false);
  const [projSystemId, setProjSystemId] = useState(state.systems[0]?.id || 'sys-agenticflow');
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projStack, setProjStack] = useState('TypeScript · Express · SQLite WAL · Local Ollama');

  const [isSpawnAgentOpen, setIsSpawnAgentOpen] = useState(false);
  const [agName, setAgName] = useState('');
  const [agRole, setAgRole] = useState('worker');
  const [agBadge, setAgBadge] = useState('');
  const [agDesc, setAgDesc] = useState('');
  const [agTags, setAgTags] = useState('Autonomous, Zero-Trust, Local-LLM');

  // Task Artifact Inspector
  const [inspectTask, setInspectTask] = useState<SovereignTask | null>(null);
  const [executingTaskId, setExecutingTaskId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Pipeline Runner
  const [pipeUrl, setPipeUrl] = useState('https://example.com');
  const [pipeSystem, setPipeSystem] = useState(state.systems[0]?.id || 'sys-agenticflow');
  const [pipeObjective, setPipeObjective] = useState(
    'Architect sovereign self-hosted LangGraph + Ollama deployment with strict zero-telemetry isolation.'
  );
  const [runningPipe, setRunningPipe] = useState(false);
  const [selectedPipe, setSelectedPipe] = useState<PipelineRun | null>(state.pipelines[0] || null);

  // Engine Cycle
  const [runningCycle, setRunningCycle] = useState(false);

  // Scrap Recycler
  const [scrapInput, setScrapInput] = useState('');
  const [scrapSystem, setScrapSystem] = useState(state.systems[0]?.id || 'sys-stackstudio');
  const [scrapGems, setScrapGems] = useState<
    Array<{ id: string; title: string; moduleType: string; assignedAgent: string; priority: string; summary: string }>
  >([]);
  const [recyclingScrap, setRecyclingScrap] = useState(false);

  // Local AI Council
  const [councilProposal, setCouncilProposal] = useState('');
  const [councilUrgency, setCouncilUrgency] = useState('high');
  const [runningCouncil, setRunningCouncil] = useState(false);

  // Scout & SSRF Lab
  const [scoutUrl, setScoutUrl] = useState('https://example.com');
  const [scoutReport, setScoutReport] = useState<ScoutReport | null>(null);
  const [scouting, setScouting] = useState(false);

  // Settings
  const [llmBaseUrl, setLlmBaseUrl] = useState(state.llmConfig.baseUrl);
  const [llmModel, setLlmModel] = useState(state.llmConfig.model);
  const [autopilotInterval, setAutopilotInterval] = useState(state.engine.intervalSec);
  const [probeResult, setProbeResult] = useState<LocalLlmProbeResult | null>(null);
  const [probing, setProbing] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3800);
  };

  useEffect(() => {
    setLlmBaseUrl(state.llmConfig.baseUrl);
    setLlmModel(state.llmConfig.model);
    setAutopilotInterval(state.engine.intervalSec);
  }, [state.llmConfig.baseUrl, state.llmConfig.model, state.engine.intervalSec]);

  useEffect(() => {
    if (!chatAgent) return;
    let mounted = true;
    api
      .getAgentMessages(chatAgent.id)
      .then((res) => {
        if (mounted) setChatMessages(res.messages);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [chatAgent]);

  const openAgentChat = (agent: SovereignAgent) => {
    setChatAgent(agent);
    setChatInput('');
  };

  const handleSendModalChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatAgent || !chatInput.trim() || chatSending) return;
    const text = chatInput.trim();
    setChatInput('');
    setChatMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        channel: chatAgent.id,
        role: 'user',
        senderName: 'Operator (CEO)',
        content: text,
        modelLabel: 'Human Directive',
        createdAt: new Date().toISOString(),
      },
    ]);
    setChatSending(true);
    try {
      const { reply } = await api.sendAgentChat(chatAgent.id, text, 'agent');
      setChatMessages((prev) => [...prev, reply]);
      await onRefreshState();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Chat failed.');
    } finally {
      setChatSending(false);
    }
  };

  const handleRunCycle = async () => {
    setRunningCycle(true);
    try {
      await api.runCycle();
      await onRefreshState();
      notify('Autonomous orchestrator cycle completed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cycle failed.');
    } finally {
      setRunningCycle(false);
    }
  };

  const handleRunPipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pipeUrl.trim()) return;
    setRunningPipe(true);
    try {
      const { pipeline } = await api.runPipeline({
        targetUrl: pipeUrl,
        systemId: pipeSystem,
        objective: pipeObjective,
      });
      setSelectedPipe(pipeline);
      await onRefreshState();
      notify(`Pipeline ${pipeline.id} completed (${pipeline.decision}).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Pipeline failed.');
    } finally {
      setRunningPipe(false);
    }
  };

  const handleExecuteTask = async (task: SovereignTask) => {
    setExecutingTaskId(task.id);
    try {
      await api.executeTask(task.id);
      await onRefreshState();
      notify(`Task "${task.title}" completed with code deliverables.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setExecutingTaskId(null);
    }
  };

  const handleSpawnSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sysName.trim()) return;
    await api.spawnSystem({
      name: sysName,
      domain: sysDomain || `${sysName.toLowerCase().replace(/[^a-z0-9]/g, '')}.internal`,
      archetype: sysArchetype || 'Sovereign Enclave',
      tagline: sysSummary || 'Zero-telemetry isolated autonomous operations enclave.',
      leadAgent: 'Korban (קָרְבָּן)',
      architectureSummary: sysSummary || 'Isolated Docker enclave with local SQLite WAL & private Ollama inference.',
    });
    setSysName('');
    setSysDomain('');
    setSysArchetype('');
    setSysSummary('');
    setIsSpawnSystemOpen(false);
    await onRefreshState();
    notify('New sovereign system enclave provisioned.');
  };

  const handleSpawnProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    await api.spawnProject({
      systemId: projSystemId,
      name: projName,
      description: projDesc || 'Autonomous zero-telemetry build.',
      architectureStack: projStack,
      managerName: 'Orion',
    });
    setProjName('');
    setProjDesc('');
    setIsSpawnProjectOpen(false);
    await onRefreshState();
    notify('Project spawned with autonomous task decomposition.');
  };

  const handleSpawnAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agName.trim()) return;
    await api.spawnAgent({
      name: agName,
      role: agRole,
      badgeTitle: agBadge || 'Autonomous Specialist Node',
      description: agDesc || 'Zero-telemetry autonomous agent registered in ONVI.',
      systemId: state.systems[0]?.id || 'sys-agenticflow',
      tags: agTags,
    });
    setAgName('');
    setAgBadge('');
    setAgDesc('');
    setIsSpawnAgentOpen(false);
    await onRefreshState();
    notify(`Agent "${agName}" registered into ONVI hierarchy.`);
  };

  const handleRecycleScrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scrapInput.trim()) return;
    setRecyclingScrap(true);
    try {
      const res = await api.recycleScrap(scrapInput, scrapSystem);
      setScrapGems(res.gems);
      await onRefreshState();
      notify(`Gem-Miner extracted ${res.gems.length} modular gems.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Scrap analysis failed.');
    } finally {
      setRecyclingScrap(false);
    }
  };

  const handlePromoteGem = async (gem: { title: string; assignedAgent: string; priority: string; summary: string }) => {
    await api.createTask({
      title: gem.title,
      description: gem.summary,
      assignedAgent: gem.assignedAgent,
      priority: gem.priority,
    });
    await onRefreshState();
    notify(`Promoted "${gem.title}" into executable task queue.`);
  };

  const handleRunCouncil = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!councilProposal.trim()) return;
    setRunningCouncil(true);
    try {
      await api.runCouncil(councilProposal, councilUrgency);
      setCouncilProposal('');
      await onRefreshState();
      notify('Local Multi-Persona Council deliberation complete.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Council run failed.');
    } finally {
      setRunningCouncil(false);
    }
  };

  const handleScoutInspect = async (override?: string) => {
    const target = (override ?? scoutUrl).trim();
    if (!target) return;
    setScouting(true);
    try {
      const { report } = await api.inspectUrl(target);
      setScoutReport(report);
      await onRefreshState();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Inspection failed.');
    } finally {
      setScouting(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateLocalLlm(llmBaseUrl, llmModel);
      await api.updateAutopilot(state.engine.autopilotEnabled, autopilotInterval);
      await onRefreshState();
      notify('Sovereign local LLM & heartbeat configuration saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save settings.');
    }
  };

  const handleProbeLlm = async () => {
    setProbing(true);
    try {
      const res = await api.probeLocalLlm();
      setProbeResult(res);
    } finally {
      setProbing(false);
    }
  };

  const copyCode = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const korban = state.agents.find((a) => a.id === 'agent-korban') || state.agents[0];
  const searchLower = globalSearch.toLowerCase().trim();
  const filteredAgents = state.agents.filter((a) => {
    const roleMatch = roleFilter === 'all' || a.role === roleFilter;
    const textMatch =
      !searchLower ||
      a.name.toLowerCase().includes(searchLower) ||
      a.badgeTitle.toLowerCase().includes(searchLower) ||
      a.tags.some((t) => t.toLowerCase().includes(searchLower));
    return roleMatch && textMatch;
  });

  const pendingTasks = state.tasks.filter((t) => t.status === 'pending').length;
  const completedTasks = state.tasks.filter((t) => t.status === 'completed').length;

  const headerMeta: Record<ExecutiveTab, { title: string; subtitle: string }> = {
    'command-centre': {
      title: 'Command Centre',
      subtitle: 'ONVI autonomous multi-agent orchestration, live pipelines & zero-telemetry control room',
    },
    systems: {
      title: 'Sovereign Systems & Enclaves',
      subtitle: 'AgenticFlow, StackStudio, and AdvisoryCloud containerized execution architectures',
    },
    projects: {
      title: 'Projects & Autonomous Queue',
      subtitle: 'Containerized builds, taskforce squads, and live code artifact synthesis',
    },
    workforce: {
      title: 'AI Workforce Hierarchy',
      subtitle: `Monitor and direct ${state.agents.length} autonomous local agents across ONVI`,
    },
    'scrap-miner': {
      title: 'Scrap Bank & Code Recycler',
      subtitle: 'Transform raw notes, plans, and legacy snippets into executable sovereign modules',
    },
    council: {
      title: 'Local Sovereign AI Council',
      subtitle: 'Zero-cloud multi-persona security, architecture, and execution triage',
    },
    'scout-ops': {
      title: 'Scout & SSRF Sandbox Ops',
      subtitle: 'Hardened external URL recon with live CIDR/DNS SSRF firewall verification',
    },
    settings: {
      title: 'Settings & Sovereign Config',
      subtitle: 'Private local LLM endpoint, autopilot heartbeat, zero-telemetry audit & SQLite snapshot',
    },
  };

  const navButtons: Array<{ id: ExecutiveTab; label: string; icon: React.ReactNode; count?: number }> = [
    { id: 'command-centre', label: 'Command Centre', icon: <LayoutGrid className="w-4 h-4 shrink-0" /> },
    { id: 'systems', label: 'Sovereign Systems', icon: <Landmark className="w-4 h-4 shrink-0" /> },
    { id: 'projects', label: 'Projects & Queue', icon: <FolderGit2 className="w-4 h-4 shrink-0" />, count: pendingTasks },
    { id: 'workforce', label: 'AI Workforce', icon: <Bot className="w-4 h-4 shrink-0" /> },
    { id: 'scrap-miner', label: 'Scrap Recycler', icon: <Wrench className="w-4 h-4 shrink-0" /> },
    { id: 'council', label: 'Local AI Council', icon: <ShieldAlert className="w-4 h-4 shrink-0" /> },
    { id: 'scout-ops', label: 'Scout & Sandbox', icon: <Globe className="w-4 h-4 shrink-0" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <div className="h-screen w-full flex bg-slate-50 text-slate-900 overflow-hidden">
      {/* LEFT SIDEBAR — Preserving exact KOMMANDRA Ops Light Branding */}
      <aside
        className={`bg-white border-r border-slate-200 shrink-0 transition-all duration-200 flex flex-col justify-between ${
          isSidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="p-4 space-y-5 overflow-y-auto">
          {/* App Brand */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-pink-400 via-rose-300 to-sky-300 flex items-center justify-center text-slate-950 font-bold shadow-sm shrink-0">
              ✦
            </div>
            {!isSidebarCollapsed && (
              <div className="min-w-0">
                <div className="font-bold text-sm tracking-tight text-slate-900 leading-tight flex items-center gap-1.5">
                  <span className="truncate">KOMMANDRA Ops</span>
                </div>
                <div className="text-[11px] text-slate-500 font-medium truncate">ONVI Sovereign Suite</div>
              </div>
            )}
          </div>

          {/* Korban Co-Partner Card */}
          {korban && (
            <button
              onClick={() => openAgentChat(korban)}
              className={`w-full rounded-2xl border border-pink-100 bg-pink-50/50 p-2.5 flex items-center justify-between cursor-pointer hover:bg-pink-100/60 transition-all text-left ${
                isSidebarCollapsed ? 'justify-center p-2' : ''
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-pink-500 to-rose-400 text-white font-bold flex items-center justify-center text-sm shadow-sm shrink-0">
                  ק
                </div>
                {!isSidebarCollapsed && (
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-slate-900 leading-tight truncate">{korban.name}</div>
                    <div className="text-[10px] text-slate-500 truncate">Digital Co-Partner</div>
                  </div>
                )}
              </div>
              {!isSidebarCollapsed && <Activity className="w-4 h-4 text-emerald-600 shrink-0" />}
            </button>
          )}

          {/* Navigation Menu */}
          <nav className="space-y-1 pt-1">
            <button
              onClick={onOpenWorkstation}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer bg-slate-900 text-pink-300 hover:bg-slate-800 shadow-sm ring-1 ring-pink-400/30 mb-2"
            >
              <Sparkles className="w-4 h-4 shrink-0 text-pink-400" />
              {!isSidebarCollapsed && <span className="truncate">KOMMANDRA Workstation</span>}
            </button>

            {navButtons.map((btn) => (
              <button
                key={btn.id}
                onClick={() => setActiveTab(btn.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                  activeTab === btn.id
                    ? 'bg-blue-600 text-white font-semibold shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {btn.icon}
                  {!isSidebarCollapsed && <span className="truncate">{btn.label}</span>}
                </div>
                {!isSidebarCollapsed && btn.count !== undefined && btn.count > 0 && (
                  <span
                    className={`text-[10px] font-mono tabular-nums ${
                      activeTab === btn.id ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {btn.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* Collapse Sidebar */}
        <div className="p-4 border-t border-slate-100">
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="flex items-center gap-2 text-xs text-slate-500 hover:text-slate-900 transition-colors w-full justify-center py-1 cursor-pointer"
          >
            {isSidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* TOP HEADER BAR */}
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight truncate">{headerMeta[activeTab].title}</h1>
            <p className="text-xs text-slate-500 mt-0.5 truncate">{headerMeta[activeTab].subtitle}</p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter agents, systems, tasks"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 placeholder:text-slate-400"
              />
            </div>

            {korban && (
              <button
                onClick={() => openAgentChat(korban)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <div className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-[10px]">
                  ק
                </div>
                <span className="hidden md:inline">Korban</span>
                <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
              </button>
            )}

            <button
              onClick={() => setActiveTab('command-centre')}
              className="relative p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition-all cursor-pointer shrink-0"
              title="Live Engine Events"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {Math.min(9, state.events.length)}
              </span>
            </button>

            <button
              onClick={handleRunCycle}
              disabled={runningCycle}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {runningCycle ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>Run Cycle</span>
            </button>
          </div>
        </header>

        {/* Inline Toast */}
        {toast && (
          <div className="mx-6 mt-3 px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-center justify-between">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} className="text-blue-600 hover:text-blue-900 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* SCROLLABLE VIEW BODY */}
        <main className="flex-1 overflow-y-auto p-6 space-y-6 max-w-7xl w-full mx-auto">
          {/* TAB: COMMAND CENTRE */}
          {activeTab === 'command-centre' && (
            <>
              {/* Autonomous Runtime KPI Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Autonomous Agents</div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums">{state.agents.length}</div>
                  <div className="text-[11px] text-emerald-700 font-medium">All Local · Zero Cloud SDKs</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Orchestrator Heartbeat</div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums">
                    {state.engine.autopilotEnabled ? 'Active' : 'Paused'}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Cycle #{state.engine.cycleCount} · {state.engine.intervalSec}s · {sseConnected ? 'SSE Live' : 'Polling'}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Autonomous Tasks</div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums">
                    {completedTasks} / {state.tasks.length}
                  </div>
                  <div className="text-[11px] text-blue-600 font-medium tabular-nums">{pendingTasks} pending in queue</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Vector Memory & Audits</div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums">{state.memories.length}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {state.pipelines.length} pipeline runs · Local SQLite WAL
                  </div>
                </div>
              </div>

              {/* Autopilot Control Bar */}
              <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-slate-50 p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-900">ONVI Autonomous Multi-Agent Orchestrator</div>
                  <p className="text-xs text-slate-600 max-w-2xl">
                    Background scheduler automatically pulls pending engineering tasks, consults 128-dim local vector memory,
                    synthesizes deliverables via your private local LLM endpoint ({state.llmConfig.model}), and broadcasts live
                    audit events across the internal bus.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={async () => {
                      await api.updateAutopilot(!state.engine.autopilotEnabled, state.engine.intervalSec);
                      await onRefreshState();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {state.engine.autopilotEnabled ? 'Pause Autopilot' : 'Arm Autopilot'}
                  </button>
                  <button
                    onClick={onOpenWorkstation}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-pink-300 text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Open KOMMANDRA Stream</span>
                  </button>
                </div>
              </div>

              {/* 4-Stage Pipeline Launcher + Live Event Stream */}
              <div className="grid lg:grid-cols-2 gap-6">
                <form onSubmit={handleRunPipeline} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">Launch 4-Stage Sovereign Pipeline</h2>
                      <p className="text-xs text-slate-500">ScoutAgent → ArchitectAgent → GatekeeperAgent → DispatcherAgent</p>
                    </div>
                    <Zap className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Target Public URL (SSRF Firewall Enforced)</label>
                      <input
                        value={pipeUrl}
                        onChange={(e) => setPipeUrl(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Target Sovereign System</label>
                      <select
                        value={pipeSystem}
                        onChange={(e) => setPipeSystem(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                      >
                        {state.systems.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} — {s.archetype}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Architecture Objective</label>
                      <textarea
                        rows={3}
                        value={pipeObjective}
                        onChange={(e) => setPipeObjective(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={runningPipe}
                      className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {runningPipe ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                      <span>{runningPipe ? 'Running Autonomous 4-Stage Pipeline...' : 'Execute Sovereign Pipeline'}</span>
                    </button>
                  </div>

                  {selectedPipe && (
                    <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="font-bold text-slate-900">
                          {selectedPipe.decision} · {selectedPipe.qualificationScore}/100
                        </span>
                        <span className="text-blue-600">{selectedPipe.qualificationToken}</span>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{selectedPipe.architect.summary}</p>
                      <pre className="p-3 rounded-xl bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto">
                        {selectedPipe.architect.dockerSnippet}
                      </pre>
                    </div>
                  )}
                </form>

                {/* Real-Time Inter-Agent Communication Bus */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">Real-Time Inter-Agent Bus</h2>
                      <p className="text-xs text-slate-500">Live audited trace persisted in local SQLite</p>
                    </div>
                    <button
                      onClick={() => void onRefreshState()}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                      title="Refresh Event Bus"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto max-h-[430px] divide-y divide-slate-100">
                    {state.events.map((evt) => (
                      <div key={evt.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="font-semibold text-slate-900">{evt.source}</span>
                            <span className="text-slate-400">·</span>
                            <span
                              className={`font-mono ${
                                evt.status === 'success'
                                  ? 'text-emerald-700'
                                  : evt.status === 'warning'
                                    ? 'text-amber-700'
                                    : 'text-blue-600'
                              }`}
                            >
                              {evt.type}
                            </span>
                          </div>
                          <div className="text-slate-600 leading-relaxed">{evt.message}</div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                          {new Date(evt.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB: SOVEREIGN SYSTEMS */}
          {activeTab === 'systems' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div className="text-xs text-slate-500">
                  {state.systems.length} isolated sovereign enclaves registered locally
                </div>
                <button
                  onClick={() => setIsSpawnSystemOpen(true)}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Provision Enclave</span>
                </button>
              </div>
              <div className="grid md:grid-cols-3 gap-5">
                {state.systems.map((sys) => (
                  <div
                    key={sys.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                        <span>{sys.domain}</span>
                        <span className="text-emerald-700 font-semibold">{sys.status}</span>
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">{sys.name}</h3>
                        <div className="text-xs font-semibold text-blue-600">{sys.archetype}</div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{sys.architectureSummary}</p>
                      <div className="space-y-2 pt-1">
                        {sys.coreModules.map((m) => (
                          <div key={m.code} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                            <div className="font-semibold text-slate-800">
                              {m.code}. {m.name}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{m.scope}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
                      <div>
                        Lead: <span className="font-semibold text-slate-800">{sys.leadAgent}</span> · Container{' '}
                        <span className="font-mono">{sys.containerId}</span>
                      </div>
                      <div className="text-slate-400">{sys.governanceTerms}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: PROJECTS & AUTONOMOUS QUEUE */}
          {activeTab === 'projects' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="text-xs text-slate-500">
                  {state.projects.length} containerized projects · {state.tasks.length} autonomous tasks
                </div>
                <button
                  onClick={() => setIsSpawnProjectOpen(true)}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Spawn Project</span>
                </button>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                {state.projects.map((p) => (
                  <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span>{p.systemName}</span>
                      <span className="text-blue-600 uppercase">{p.status}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>
                    <div className="text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-2.5">
                      {p.architectureStack}
                    </div>
                    <div className="space-y-1.5 pt-1">
                      {p.milestones.map((m, idx) => (
                        <div key={idx} className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-700 truncate">{m.stage}</span>
                          <span
                            className={`font-mono shrink-0 ${
                              m.status === 'completed'
                                ? 'text-emerald-700'
                                : m.status === 'active'
                                  ? 'text-blue-600'
                                  : 'text-slate-400'
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Autonomous Task Table */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Autonomous Execution Queue</h2>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {pendingTasks} pending · {completedTasks} completed
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {state.tasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-900">{task.title}</span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-[11px] text-blue-600 uppercase">{task.priority}</span>
                          <span className="text-slate-400">·</span>
                          <span
                            className={`font-mono text-[11px] ${
                              task.status === 'completed' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {task.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{task.description}</p>
                        <div className="text-[11px] text-slate-500">
                          Agent: {task.assignedAgent} · Project: {task.projectName}
                        </div>
                      </div>
                      <div className="shrink-0">
                        {task.status === 'completed' ? (
                          <button
                            onClick={() => setInspectTask(task)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Code className="w-3.5 h-3.5" />
                            <span>Inspect Deliverable</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => void handleExecuteTask(task)}
                            disabled={executingTaskId === task.id}
                            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            {executingTaskId === task.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            <span>Execute Agent</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: AI WORKFORCE HIERARCHY */}
          {activeTab === 'workforce' && (
            <div className="space-y-5">
              {/* Korban Executive Hub Card */}
              {korban && (
                <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-slate-50 p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-pink-500 to-rose-400 text-white font-bold text-lg flex items-center justify-center shadow-sm shrink-0">
                      ק
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {korban.name} — {korban.badgeTitle}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{korban.currentTask}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => openAgentChat(korban)}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-blue-200 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      Direct Chat with Korban
                    </button>
                    <button
                      onClick={() => setIsSpawnAgentOpen(true)}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Spawn Custom Agent</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Role Filter Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'all', label: `All Nodes (${state.agents.length})` },
                  { id: 'ceo', label: 'Executive' },
                  { id: 'core', label: 'Core Pipeline' },
                  { id: 'system', label: 'System Leads' },
                  { id: 'project', label: 'Project Ops' },
                  { id: 'worker', label: 'Specialists' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setRoleFilter(f.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      roleFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Agent Cards Grid */}
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredAgents.map((agent) => (
                  <div
                    key={agent.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4 hover:border-slate-300 transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl ${agent.avatarBg} text-white font-bold text-sm flex items-center justify-center shrink-0`}
                          >
                            {agent.avatarChar}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 truncate">{agent.name}</h3>
                            <div className="text-[11px] text-slate-500 truncate">{agent.badgeTitle}</div>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-emerald-700 shrink-0">{agent.status}</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{agent.description}</p>
                      <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-2.5">
                        {agent.currentTask}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">{agent.tags.join(' · ')}</div>
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Score {agent.performanceScore}% · {agent.tasksCompleted} runs
                      </span>
                      <button
                        onClick={() => openAgentChat(agent)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-xs font-medium cursor-pointer transition-colors"
                      >
                        Direct Chat
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: SCRAP RECYCLER */}
          {activeTab === 'scrap-miner' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <form onSubmit={handleRecycleScrap} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Gem-Miner Backlog & Snippet Recycler</h2>
                  <p className="text-xs text-slate-500">
                    Paste raw architecture notes, PDF snippets, or abandoned backlog items to extract modular ONVI tasks.
                  </p>
                </div>
                <select
                  value={scrapSystem}
                  onChange={(e) => setScrapSystem(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
                >
                  {state.systems.map((s) => (
                    <option key={s.id} value={s.id}>
                      Target System: {s.name}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={8}
                  value={scrapInput}
                  onChange={(e) => setScrapInput(e.target.value)}
                  placeholder="Paste chaotic plans, notes, or feature ideas (one per line)..."
                  className="w-full p-3 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={recyclingScrap || scrapInput.trim().length < 10}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {recyclingScrap ? 'Extracting Sovereign Modules...' : 'Mine & Extract Actionable Gems'}
                </button>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Extracted Sovereign Modules</h2>
                {scrapGems.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-100">
                    Paste raw specs on the left and run Gem-Miner to extract reusable tasks you can promote straight into the autonomous queue.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {scrapGems.map((gem) => (
                      <div key={gem.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900">{gem.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {gem.moduleType} · Assigned to {gem.assignedAgent}
                            </div>
                          </div>
                          <button
                            onClick={() => void handlePromoteGem(gem)}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                          >
                            Promote to Queue
                          </button>
                        </div>
                        <p className="text-slate-600">{gem.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: LOCAL AI COUNCIL */}
          {activeTab === 'council' && (
            <div className="space-y-6">
              <form onSubmit={handleRunCouncil} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Convene Local Multi-Persona Council</h2>
                  <p className="text-xs text-slate-500">
                    Deliberates strictly locally across Security, Architecture, Execution, and Strategy personas — zero cloud APIs.
                  </p>
                </div>
                <textarea
                  rows={3}
                  value={councilProposal}
                  onChange={(e) => setCouncilProposal(e.target.value)}
                  placeholder="Enter an engineering proposal, integration request, or architecture decision for zero-trust triage..."
                  className="w-full p-3 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white"
                />
                <div className="flex items-center justify-between">
                  <select
                    value={councilUrgency}
                    onChange={(e) => setCouncilUrgency(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
                  >
                    <option value="critical">Urgency: Critical</option>
                    <option value="high">Urgency: High</option>
                    <option value="normal">Urgency: Normal</option>
                  </select>
                  <button
                    type="submit"
                    disabled={runningCouncil || !councilProposal.trim()}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {runningCouncil ? 'Deliberating Locally...' : 'Run Council Triage'}
                  </button>
                </div>
              </form>

              <div className="space-y-4">
                {state.councilSessions.map((sess) => (
                  <div key={sess.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{sess.verdict}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{sess.proposal}</div>
                      </div>
                      <span className="text-xs font-mono text-blue-700 tabular-nums">
                        Consensus {sess.consensusScore}% · {sess.llmProvider}
                      </span>
                    </div>
                    <div className="grid md:grid-cols-2 gap-3">
                      {sess.perspectives.map((p, idx) => (
                        <div key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900">{p.persona}</span>
                            <span className="font-mono text-[10px] text-blue-600">{p.stance}</span>
                          </div>
                          <p className="text-slate-600 leading-relaxed">{p.analysis}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: SCOUT & SSRF SANDBOX OPS */}
          {activeTab === 'scout-ops' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">SSRF-Hardened ScoutAgent Inspector</h2>
                  <p className="text-xs text-slate-500">
                    Validates URLs against private IPv4/IPv6 CIDR blocks, loopback, cloud metadata (169.254.169.254), and DNS rebinding before issuing bounded non-redirecting HTTP probes.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={scoutUrl}
                    onChange={(e) => setScoutUrl(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white font-mono"
                  />
                  <button
                    onClick={() => void handleScoutInspect()}
                    disabled={scouting}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {scouting ? 'Inspecting...' : 'Run Scout Probe'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    onClick={() => {
                      setScoutUrl('http://127.0.0.1:3000/api/health');
                      void handleScoutInspect('http://127.0.0.1:3000/api/health');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium cursor-pointer"
                  >
                    Verify Block: 127.0.0.1
                  </button>
                  <button
                    onClick={() => {
                      setScoutUrl('http://169.254.169.254/latest/meta-data/');
                      void handleScoutInspect('http://169.254.169.254/latest/meta-data/');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium cursor-pointer"
                  >
                    Verify Block: Cloud Metadata
                  </button>
                  <button
                    onClick={() => {
                      setScoutUrl('file:///etc/passwd');
                      void handleScoutInspect('file:///etc/passwd');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium cursor-pointer"
                  >
                    Verify Block: file:// Scheme
                  </button>
                  <button
                    onClick={() => {
                      setScoutUrl('https://example.com');
                      void handleScoutInspect('https://example.com');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium cursor-pointer"
                  >
                    Inspect Public: example.com
                  </button>
                </div>

                {scoutReport && (
                  <div className="p-4 rounded-xl bg-slate-950 text-slate-100 space-y-2 text-xs font-mono">
                    <div className="flex items-center justify-between">
                      <span className={scoutReport.safe ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                        {scoutReport.safe ? 'PASS · PUBLIC ORIGIN VERIFIED' : 'BLOCKED · SSRF FIREWALL TRIGGERED'}
                      </span>
                      <span className="text-slate-400 tabular-nums">{scoutReport.latencyMs}ms</span>
                    </div>
                    {scoutReport.blockedReason ? (
                      <div className="text-rose-200">{scoutReport.blockedReason}</div>
                    ) : (
                      <div className="space-y-1 text-slate-300">
                        <div>
                          URL: {scoutReport.targetUrl} · HTTP: {scoutReport.httpStatus || 'Sandbox Isolated'} · Posture:{' '}
                          {scoutReport.postureScore}/100
                        </div>
                        <div>Server: {scoutReport.serverHeader}</div>
                        <div>Signals: {scoutReport.detectedSignals.join(', ')}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: SOVEREIGN SETTINGS */}
          {activeTab === 'settings' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <form onSubmit={handleSaveSettings} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Private Local AI Model Configuration</h2>
                  <p className="text-xs text-slate-500">
                    Connect Ollama, vLLM, llama.cpp, or LM Studio strictly on localhost or private LAN. Public cloud LLM domains are blocked at the server boundary.
                  </p>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Local Inference Base URL</label>
                    <input
                      value={llmBaseUrl}
                      onChange={(e) => setLlmBaseUrl(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Custom Local Model Identifier</label>
                    <input
                      value={llmModel}
                      onChange={(e) => setLlmModel(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Autopilot Heartbeat Interval (seconds)</label>
                    <input
                      type="number"
                      min={15}
                      max={600}
                      value={autopilotInterval}
                      onChange={(e) => setAutopilotInterval(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono tabular-nums"
                    />
                  </div>
                  {probeResult && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className={probeResult.reachable ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                        {probeResult.reachable ? 'Local Model Reachable' : 'Offline Deterministic Core Active'} ({probeResult.latencyMs}ms)
                      </div>
                      <div className="text-slate-600">{probeResult.message}</div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                    >
                      Save Configuration
                    </button>
                    <button
                      type="button"
                      onClick={handleProbeLlm}
                      disabled={probing}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
                    >
                      {probing ? 'Testing...' : 'Probe Local Endpoint'}
                    </button>
                  </div>
                </div>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Zero-Trust Fortress & Local Persistence</h2>
                  <p className="text-xs text-slate-500">Verified security posture and offline SQLite snapshot controls.</p>
                </div>
                <div className="space-y-2 text-xs">
                  {[
                    'Zero Third-Party Telemetry / Analytics / Font CDNs',
                    'Local LLM Isolation Guard Blocking Cloud AI Domains',
                    'Strict DNS + IPv4/IPv6 CIDR SSRF Firewall on ScoutAgent',
                    'scrypt Passphrase Hashing + In-Memory HMAC Bearer Sessions',
                    'Parameterized SQLite WAL Persistence (data/onvi_sovereign.db)',
                  ].map((item) => (
                    <div key={item} className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-emerald-900 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    onClick={() => void api.downloadSnapshot().then(() => notify('Offline SQLite snapshot exported.'))}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export SQLite Snapshot</span>
                  </button>
                  <button
                    onClick={onLogout}
                    className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Lock Sovereign Vault</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* DIRECT AGENT CHAT MODAL */}
      {chatAgent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl h-[75vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl ${chatAgent.avatarBg} text-white font-bold flex items-center justify-center`}>
                  {chatAgent.avatarChar}
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">{chatAgent.name}</div>
                  <div className="text-[11px] text-slate-500">{chatAgent.badgeTitle} · Local Zero-Telemetry Stream</div>
                </div>
              </div>
              <button onClick={() => setChatAgent(null)} className="text-slate-400 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
              {chatMessages.length === 0 && (
                <div className="p-4 rounded-xl bg-white border border-slate-200 text-xs text-slate-600">
                  Direct channel open with <strong>{chatAgent.name}</strong>. Send an instruction or run slash commands like{' '}
                  <span className="font-mono text-blue-600">/cycle</span>,{' '}
                  <span className="font-mono text-blue-600">/scout https://example.com</span>, or{' '}
                  <span className="font-mono text-blue-600">/pipeline https://example.com Build local VPC</span>.
                </div>
              )}
              {chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`p-3.5 rounded-2xl text-xs whitespace-pre-wrap leading-relaxed max-w-[88%] ${
                    m.role === 'user'
                      ? 'ml-auto bg-blue-600 text-white'
                      : 'mr-auto bg-white border border-slate-200 text-slate-800'
                  }`}
                >
                  <div className={`text-[10px] mb-1 font-mono ${m.role === 'user' ? 'text-blue-100' : 'text-slate-400'}`}>
                    {m.senderName} · {m.modelLabel}
                  </div>
                  {m.content}
                </div>
              ))}
              {chatSending && (
                <div className="text-xs text-slate-500 flex items-center gap-2 px-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                  <span>{chatAgent.name} is synthesizing locally...</span>
                </div>
              )}
            </div>
            <form onSubmit={handleSendModalChat} className="p-3 border-t border-slate-200 bg-white flex gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={`Instruct ${chatAgent.name}...`}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={chatSending || !chatInput.trim()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TASK DELIVERABLE ARTIFACT MODAL */}
      {inspectTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 bg-emerald-50/70 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>{inspectTask.title}</span>
                </h3>
                <p className="text-xs text-slate-600">Executed by {inspectTask.assignedAgent} · Local Sovereign Synthesis</p>
              </div>
              <button onClick={() => setInspectTask(null)} className="text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {inspectTask.resultSummary && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed">
                  {inspectTask.resultSummary}
                </div>
              )}
              {inspectTask.deliverables?.map((d, i) => (
                <div key={i} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-900">{d.title}</div>
                  <p className="text-slate-600 whitespace-pre-wrap">{d.content}</p>
                </div>
              ))}
              {inspectTask.codeSnippets?.map((s, i) => (
                <div key={i} className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 text-slate-100">
                  <div className="px-3 py-1.5 bg-slate-900 text-slate-400 flex justify-between items-center text-[11px] font-mono">
                    <span>{s.filename}</span>
                    <button
                      onClick={() => copyCode(`${inspectTask.id}-${i}`, s.code)}
                      className="text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === `${inspectTask.id}-${i}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === `${inspectTask.id}-${i}` ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="p-3 text-[11px] font-mono overflow-x-auto">{s.code}</pre>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SPAWN SYSTEM MODAL */}
      {isSpawnSystemOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSpawnSystem} className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Provision Sovereign System Enclave</h3>
            <input
              value={sysName}
              onChange={(e) => setSysName(e.target.value)}
              placeholder="System Name (e.g. VaultGrid)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
              required
            />
            <input
              value={sysDomain}
              onChange={(e) => setSysDomain(e.target.value)}
              placeholder="Internal Domain (e.g. vaultgrid.internal)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <input
              value={sysArchetype}
              onChange={(e) => setSysArchetype(e.target.value)}
              placeholder="Archetype (e.g. The Security Foundry)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <textarea
              rows={3}
              value={sysSummary}
              onChange={(e) => setSysSummary(e.target.value)}
              placeholder="Architecture summary & isolation boundaries..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsSpawnSystemOpen(false)} className="px-3 py-2 rounded-xl border border-slate-200 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold cursor-pointer">
                Provision Enclave
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SPAWN PROJECT MODAL */}
      {isSpawnProjectOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSpawnProject} className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Spawn Autonomous Project</h3>
            <select
              value={projSystemId}
              onChange={(e) => setProjSystemId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              {state.systems.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
              placeholder="Project Name"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
              required
            />
            <textarea
              rows={3}
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              placeholder="Technical deliverables & sovereignty constraints..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <input
              value={projStack}
              onChange={(e) => setProjStack(e.target.value)}
              placeholder="Architecture Stack"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsSpawnProjectOpen(false)} className="px-3 py-2 rounded-xl border border-slate-200 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold cursor-pointer">
                Spawn & Decompose Tasks
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SPAWN AGENT MODAL */}
      {isSpawnAgentOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSpawnAgent} className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Spawn Custom Autonomous Agent</h3>
            <input
              value={agName}
              onChange={(e) => setAgName(e.target.value)}
              placeholder="Agent Name (e.g. Cipher-09)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
              required
            />
            <select value={agRole} onChange={(e) => setAgRole(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200">
              <option value="core">Core Pipeline</option>
              <option value="system">System Lead</option>
              <option value="project">Project Ops</option>
              <option value="worker">Specialist Worker</option>
            </select>
            <input
              value={agBadge}
              onChange={(e) => setAgBadge(e.target.value)}
              placeholder="Role Title (e.g. Local LoRA Evaluator)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <textarea
              rows={3}
              value={agDesc}
              onChange={(e) => setAgDesc(e.target.value)}
              placeholder="Responsibilities & autonomous capabilities..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <input
              value={agTags}
              onChange={(e) => setAgTags(e.target.value)}
              placeholder="Comma-separated skills"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsSpawnAgentOpen(false)} className="px-3 py-2 rounded-xl border border-slate-200 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold cursor-pointer">
                Register Agent
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
