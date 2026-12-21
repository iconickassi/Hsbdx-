import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUp,
  BookOpen,
  Bot,
  Brain,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Code,
  Copy,
  Cpu,
  Download,
  Eye,
  FileText,
  GitCompare,
  Layers,
  Loader2,
  Lock,
  Mail,
  Menu,
  Microscope,
  Moon,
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
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  ChatMessage,
  LocalLlmProbeResult,
  MemoryRecord,
  OnviFullState,
  PipelineRun,
  ScoutReport,
  SovereignDispatch,
  SovereignTask,
} from '../types/onvi';

type WorkstationModule =
  | 'chat'
  | 'search'
  | 'dispatch'
  | 'tools'
  | 'brain'
  | 'schedule'
  | 'compare'
  | 'cookbook'
  | 'research'
  | 'notes'
  | 'tasks';

interface KommandraWorkstationProps {
  state: OnviFullState;
  sseConnected: boolean;
  onRefreshState: () => Promise<void>;
  onOpenExecutive: (tab?: string) => void;
  onLogout: () => Promise<void>;
}

export const KommandraWorkstation: React.FC<KommandraWorkstationProps> = ({
  state,
  sseConnected,
  onRefreshState,
  onOpenExecutive,
  onLogout,
}) => {
  const [activeModule, setActiveModule] = useState<WorkstationModule>('chat');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [chatMode, setChatMode] = useState<'chat' | 'agent'>('agent');
  const [selectedAgentId, setSelectedAgentId] = useState<string>('agent-korban');
  const [isAudienceOpen, setIsAudienceOpen] = useState(false);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Setup modal (Local LLM & Vault)
  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [llmBaseUrl, setLlmBaseUrl] = useState(state.llmConfig.baseUrl);
  const [llmModel, setLlmModel] = useState(state.llmConfig.model);
  const [llmProbe, setLlmProbe] = useState<LocalLlmProbeResult | null>(null);
  const [isProbing, setIsProbing] = useState(false);
  const [setupMessage, setSetupMessage] = useState<string | null>(null);

  // Search module
  const [searchQuery, setSearchQuery] = useState('');
  const [memoryResults, setMemoryResults] = useState<MemoryRecord[]>(state.memories);
  const [isSearchingMem, setIsSearchingMem] = useState(false);

  // Dispatch module
  const [selectedDispatch, setSelectedDispatch] = useState<SovereignDispatch | null>(state.dispatches[0] || null);
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeRecipient, setComposeRecipient] = useState('Korban (קָרְבָּן)');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');

  // Tools & Research module
  const [scoutUrl, setScoutUrl] = useState('https://example.com');
  const [scoutReport, setScoutReport] = useState<ScoutReport | null>(null);
  const [isScouting, setIsScouting] = useState(false);

  const [pipeUrl, setPipeUrl] = useState('https://example.com');
  const [pipeSystem, setPipeSystem] = useState(state.systems[0]?.id || 'sys-agenticflow');
  const [pipeObjective, setPipeObjective] = useState(
    'Design self-hosted zero-telemetry agent infrastructure with local Ollama inference.'
  );
  const [isRunningPipe, setIsRunningPipe] = useState(false);
  const [latestPipe, setLatestPipe] = useState<PipelineRun | null>(state.pipelines[0] || null);

  // Brain / Council module
  const [councilProposal, setCouncilProposal] = useState('');
  const [councilUrgency, setCouncilUrgency] = useState('high');
  const [isRunningCouncil, setIsRunningCouncil] = useState(false);

  // Notes module
  const [noteTitle, setNoteTitle] = useState('');
  const [noteCategory, setNoteCategory] = useState('Architecture');
  const [noteContent, setNoteContent] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  // Tasks module
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskAgent, setNewTaskAgent] = useState('ArchitectAgent (Blueprint-02)');
  const [newTaskPriority, setNewTaskPriority] = useState('high');
  const [executingTaskId, setExecutingTaskId] = useState<string | null>(null);
  const [inspectTask, setInspectTask] = useState<SovereignTask | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isRunningCycle, setIsRunningCycle] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const selectedAgent = state.agents.find((a) => a.id === selectedAgentId) || state.agents[0];

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3800);
  };

  useEffect(() => {
    setLlmBaseUrl(state.llmConfig.baseUrl);
    setLlmModel(state.llmConfig.model);
  }, [state.llmConfig.baseUrl, state.llmConfig.model]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setMemoryResults(state.memories);
    }
  }, [state.memories, searchQuery]);

  useEffect(() => {
    let active = true;
    api
      .getAgentMessages(selectedAgentId)
      .then((res) => {
        if (active) setMessages(res.messages);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedAgentId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const handleSendChat = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text || isGenerating) return;

    if (text === '/setup') {
      setIsSetupOpen(true);
      setChatInput('');
      return;
    }
    if (text === '/backup') {
      setChatInput('');
      await handleDownloadSnapshot();
      return;
    }

    const tempUser: ChatMessage = {
      id: `tmp-${Date.now()}`,
      channel: selectedAgentId,
      role: 'user',
      senderName: 'Operator (CEO)',
      content: text,
      modelLabel: 'Human Directive',
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUser]);
    if (!overrideText) setChatInput('');
    setIsGenerating(true);

    try {
      const { reply } = await api.sendAgentChat(selectedAgentId, text, chatMode);
      setMessages((prev) => [...prev, reply]);
      await onRefreshState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Agent directive failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadSnapshot = async () => {
    try {
      await api.downloadSnapshot();
      showToast('Verified local SQLite sovereign snapshot downloaded.');
      await onRefreshState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Snapshot export failed.');
    }
  };

  const handleTriggerCycle = async () => {
    setIsRunningCycle(true);
    try {
      await api.runCycle();
      await onRefreshState();
      showToast('Autonomous engine cycle completed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cycle trigger failed.');
    } finally {
      setIsRunningCycle(false);
    }
  };

  const handleSaveLlm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupMessage(null);
    try {
      await api.updateLocalLlm(llmBaseUrl, llmModel);
      await onRefreshState();
      setSetupMessage('Saved local private LLM configuration.');
    } catch (err) {
      setSetupMessage(err instanceof Error ? err.message : 'Could not update LLM config.');
    }
  };

  const handleProbeLlm = async () => {
    setIsProbing(true);
    try {
      const res = await api.probeLocalLlm();
      setLlmProbe(res);
    } catch (err) {
      setSetupMessage(err instanceof Error ? err.message : 'Probe failed.');
    } finally {
      setIsProbing(false);
    }
  };

  const handleSearchMemory = async (q: string) => {
    setSearchQuery(q);
    setIsSearchingMem(true);
    try {
      const res = await api.searchMemory(q, 12);
      setMemoryResults(res.memories);
    } catch {
      // ignore
    } finally {
      setIsSearchingMem(false);
    }
  };

  const handleRunScout = async (target?: string) => {
    const url = (target ?? scoutUrl).trim();
    if (!url) return;
    setIsScouting(true);
    try {
      const { report } = await api.inspectUrl(url);
      setScoutReport(report);
      await onRefreshState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Scout inspection failed.');
    } finally {
      setIsScouting(false);
    }
  };

  const handleRunPipeline = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!pipeUrl.trim()) return;
    setIsRunningPipe(true);
    try {
      const { pipeline } = await api.runPipeline({
        targetUrl: pipeUrl,
        systemId: pipeSystem,
        objective: pipeObjective,
      });
      setLatestPipe(pipeline);
      await onRefreshState();
      showToast(`Pipeline ${pipeline.id} finished (${pipeline.decision}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Pipeline failed.');
    } finally {
      setIsRunningPipe(false);
    }
  };

  const handleRunCouncil = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!councilProposal.trim()) return;
    setIsRunningCouncil(true);
    try {
      await api.runCouncil(councilProposal, councilUrgency);
      setCouncilProposal('');
      await onRefreshState();
      showToast('Local Sovereign Council deliberation archived.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Council run failed.');
    } finally {
      setIsRunningCouncil(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    setIsSavingNote(true);
    try {
      await api.createNote({
        title: noteTitle,
        content: noteContent,
        category: noteCategory,
        tags: ['Sovereign', noteCategory],
      });
      setNoteTitle('');
      setNoteContent('');
      await onRefreshState();
      showToast('Note persisted to local SQLite.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    await api.deleteNote(id);
    await onRefreshState();
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    await api.createTask({
      title: newTaskTitle,
      description: newTaskDesc || newTaskTitle,
      assignedAgent: newTaskAgent,
      priority: newTaskPriority,
    });
    setNewTaskTitle('');
    setNewTaskDesc('');
    await onRefreshState();
    showToast('Task queued in autonomous backlog.');
  };

  const handleExecuteTask = async (task: SovereignTask) => {
    setExecutingTaskId(task.id);
    try {
      await api.executeTask(task.id);
      await onRefreshState();
      showToast(`Task "${task.title}" completed with code deliverables.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setExecutingTaskId(null);
    }
  };

  const handleSendDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeSubject.trim() || !composeBody.trim()) return;
    await api.sendDispatch({
      recipient: composeRecipient,
      subject: composeSubject,
      body: composeBody,
    });
    setComposeSubject('');
    setComposeBody('');
    setIsComposeOpen(false);
    await onRefreshState();
    showToast('Local zero-telemetry directive dispatched.');
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const unreadDispatches = state.dispatches.filter((d) => d.unread).length;
  const pendingTasksCount = state.tasks.filter((t) => t.status === 'pending').length;

  const navItems: Array<{
    id: WorkstationModule;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'search', label: 'Search Memory', icon: <Search className="w-4 h-4 text-pink-300/80" /> },
    { id: 'dispatch', label: 'Local Dispatch', icon: <Mail className="w-4 h-4 text-pink-300/80" />, badge: unreadDispatches },
    { id: 'tools', label: 'Tools & Pipeline', icon: <Wrench className="w-4 h-4 text-sky-300/80" /> },
    { id: 'brain', label: 'Brain Council', icon: <Brain className="w-4 h-4 text-pink-300/80" /> },
    { id: 'schedule', label: 'Heartbeat Loop', icon: <CalendarIcon className="w-4 h-4 text-sky-300/80" /> },
    { id: 'compare', label: 'System Matrix', icon: <GitCompare className="w-4 h-4 text-pink-300/80" /> },
    { id: 'cookbook', label: 'Playbooks', icon: <BookOpen className="w-4 h-4 text-sky-300/80" /> },
    { id: 'research', label: 'Deep Recon', icon: <Microscope className="w-4 h-4 text-pink-300/80" /> },
    { id: 'notes', label: 'Notes', icon: <FileText className="w-4 h-4 text-sky-300/80" /> },
    { id: 'tasks', label: 'Tasks', icon: <CheckSquare className="w-4 h-4 text-pink-300/80" />, badge: pendingTasksCount },
  ];

  return (
    <div className="h-screen w-full flex bg-[#0b0f19] text-slate-100 overflow-hidden relative">
      {/* Subtle celestial ambient radial glow matching KOMMANDRA */}
      <div
        className="pointer-events-none absolute top-0 left-1/3 w-[520px] h-[360px] rounded-full opacity-15 blur-3xl z-0"
        style={{ background: 'radial-gradient(circle, rgba(244,114,182,0.45) 0%, rgba(56,189,248,0.22) 60%, transparent 80%)' }}
      />

      {/* 1. LEFT OBSIDIAN SIDEBAR */}
      <aside
        className={`${
          isSidebarOpen ? 'w-64' : 'w-[70px]'
        } shrink-0 bg-[#0d1220] border-r border-slate-800/80 flex flex-col justify-between transition-all duration-200 relative z-20`}
      >
        <div className="p-3 space-y-2 overflow-y-auto">
          {/* Top Brand Row */}
          <div className="flex items-center justify-between px-1.5 py-2">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-pink-200 hover:bg-slate-800/70 transition-colors cursor-pointer"
              title="Toggle Sidebar"
            >
              <Menu className="w-4 h-4" />
            </button>
            {isSidebarOpen && (
              <div className="flex items-center gap-2 flex-1 ml-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-pink-400 via-rose-300 to-sky-300 flex items-center justify-center text-[#0f172a] font-bold text-xs shrink-0">
                  ✦
                </div>
                <span className="font-semibold text-sm tracking-tight bg-gradient-to-r from-pink-300 via-rose-200 to-sky-200 bg-clip-text text-transparent truncate">
                  KOMMANDRA
                </span>
                <span className="text-[10px] font-mono text-pink-300/80 shrink-0">ONVI</span>
              </div>
            )}
          </div>

          {/* New Chat / Stream Button */}
          <button
            onClick={() => {
              setActiveModule('chat');
              setChatInput('');
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-pink-200/90 hover:text-white hover:bg-pink-500/15 border border-pink-500/20 transition-all cursor-pointer group"
          >
            <Plus className="w-4 h-4 text-pink-300 shrink-0 group-hover:rotate-90 transition-transform" />
            {isSidebarOpen && <span className="font-semibold whitespace-nowrap">Command Stream</span>}
          </button>

          {/* Module Navigation */}
          <nav className="space-y-1 pt-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveModule(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                  activeModule === item.id
                    ? 'bg-pink-500/20 text-pink-200 border border-pink-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="shrink-0">{item.icon}</span>
                  {isSidebarOpen && <span className="truncate">{item.label}</span>}
                </div>
                {isSidebarOpen && item.badge !== undefined && item.badge > 0 && (
                  <span className="text-[10px] font-mono tabular-nums text-pink-300">{item.badge}</span>
                )}
              </button>
            ))}

            {/* Switch to Executive Command Centre */}
            <button
              onClick={() => onOpenExecutive('command-centre')}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-pink-200 hover:bg-slate-800/50 transition-all cursor-pointer mt-2"
              title="Switch to Executive Command Centre"
            >
              <Moon className="w-4 h-4 text-sky-300/80 shrink-0" />
              {isSidebarOpen && <span className="truncate">Executive View</span>}
            </button>
          </nav>
        </div>

        {/* Bottom Operator Info & Setup */}
        <div className="p-2.5 border-t border-slate-800/80 flex items-center justify-between bg-[#0a0e19]">
          <button
            onClick={() => setIsSetupOpen(true)}
            className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-slate-800/60 cursor-pointer transition-colors flex-1 min-w-0 text-left"
          >
            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-pink-400 to-sky-400 text-slate-950 text-xs font-bold flex items-center justify-center shrink-0">
              K
            </div>
            {isSidebarOpen && (
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-medium text-slate-200 leading-none truncate">Operator (CEO)</span>
                <span className="text-[10px] text-pink-300/80 leading-none mt-1 truncate font-mono">
                  {state.llmConfig.model}
                </span>
              </div>
            )}
          </button>
          {isSidebarOpen && (
            <button
              onClick={() => setIsSetupOpen(true)}
              className="p-2 rounded-xl text-slate-400 hover:text-pink-300 hover:bg-slate-800/60 transition-colors cursor-pointer"
              title="Local Model & Vault Setup"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* 2. MAIN CENTER WORKSPACE */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#0b0f19] overflow-hidden relative z-10">
        {/* Top Header Bar */}
        <header className="h-14 shrink-0 flex items-center justify-between px-6 border-b border-pink-500/10 bg-[#0d1220]/90 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => onOpenExecutive('workforce')}
              className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-pink-500/20 hover:text-pink-200 border border-slate-700/60 text-xs text-slate-300 font-medium transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-pink-300" />
              <span>Workforce Dashboard</span>
            </button>
            <span className="hidden lg:inline text-[11px] font-mono text-slate-400">
              {sseConnected ? 'Bus Linked' : 'Syncing'} · Cycles: {state.engine.cycleCount} · Zero-Telemetry
            </span>
          </div>

          {/* Center Audience / Module Selector */}
          <div className="relative">
            {activeModule === 'chat' ? (
              <div>
                <button
                  onClick={() => setIsAudienceOpen(!isAudienceOpen)}
                  className="flex items-center gap-2 text-xs font-medium text-slate-200 hover:text-pink-200 px-3 py-1.5 rounded-xl bg-slate-800/40 hover:bg-slate-800 border border-pink-500/15 transition-all cursor-pointer whitespace-nowrap"
                >
                  <span className="font-semibold text-pink-100">{selectedAgent?.name || 'Korban'}</span>
                  <span className="text-slate-400">Stream</span>
                  <ChevronDown className="w-3.5 h-3.5 text-pink-300/80" />
                </button>
                {isAudienceOpen && (
                  <div className="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 w-72 bg-[#111626] border border-pink-500/25 rounded-2xl shadow-2xl py-1.5 z-50 text-xs max-h-80 overflow-y-auto">
                    {state.agents.map((ag) => (
                      <button
                        key={ag.id}
                        onClick={() => {
                          setSelectedAgentId(ag.id);
                          setIsAudienceOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-2 hover:bg-pink-500/15 transition-colors cursor-pointer flex flex-col ${
                          selectedAgentId === ag.id ? 'text-pink-300 font-semibold bg-pink-500/10' : 'text-slate-300'
                        }`}
                      >
                        <span>{ag.name}</span>
                        <span className="text-[10px] text-slate-400 truncate">{ag.badgeTitle}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span className="text-xs font-semibold text-pink-200 capitalize tracking-wide">
                {activeModule.replace('-', ' ')} Module
              </span>
            )}
          </div>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleTriggerCycle}
              disabled={isRunningCycle}
              className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/60 text-xs text-slate-200 transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              title="Run Autonomous Cycle Now"
            >
              {isRunningCycle ? <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-300" /> : <Play className="w-3.5 h-3.5 text-pink-300" />}
              <span className="hidden sm:inline">Run Cycle</span>
            </button>
            <button
              onClick={handleDownloadSnapshot}
              className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/60 text-xs text-slate-200 transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              title="Export Local SQLite Snapshot"
            >
              <Download className="w-3.5 h-3.5 text-sky-300" />
              <span className="hidden sm:inline">Snapshot</span>
            </button>
            <button
              onClick={() => setIsSetupOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-pink-500/20 to-rose-500/20 hover:from-pink-500/30 hover:to-rose-500/30 text-pink-200 border border-pink-400/40 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
            >
              /setup
            </button>
          </div>
        </header>

        {/* Inline Toast Banner */}
        {toast && (
          <div className="mx-6 mt-3 px-4 py-2 rounded-xl bg-pink-500/15 border border-pink-400/30 text-pink-100 text-xs flex items-center justify-between">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} className="text-pink-300 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* DYNAMIC MODULE CANVAS */}
        {activeModule === 'chat' && (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col justify-between">
            {messages.length === 0 ? (
              /* DREAMY HERO CENTER STAGE */
              <div className="my-auto flex flex-col items-center justify-center text-center space-y-4 max-w-xl mx-auto py-6">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-pink-400/30 via-rose-300/20 to-sky-400/30 border border-pink-300/40 flex items-center justify-center shadow-lg shadow-pink-500/20">
                  <Sparkles className="w-7 h-7 text-pink-300" />
                </div>
                <div className="space-y-1">
                  <h1 className="text-3xl font-light tracking-tight bg-gradient-to-r from-pink-200 via-rose-100 to-sky-200 bg-clip-text text-transparent">
                    KOMMANDRA
                  </h1>
                  <p className="text-xs text-slate-400 font-mono">
                    Dreamy Soft Aesthetic · Ruthlessly Functional · Zero-Telemetry ONVI Core
                  </p>
                </div>
                <p className="text-xs text-slate-400 max-w-md leading-relaxed">
                  Direct {state.agents.length} autonomous local agents across AgenticFlow, StackStudio, and AdvisoryCloud.
                  Execute live slash commands or switch to <strong className="text-pink-200">Autonomous Agent Mode</strong> to spawn and run tasks automatically.
                </p>
                <div className="flex items-center gap-2 text-[11px] text-pink-200/90 font-mono">
                  <Eye className="w-3.5 h-3.5 text-pink-300" />
                  <span>Channel: {selectedAgent?.name}</span>
                  <span>·</span>
                  <span>Local Model: {state.llmConfig.model}</span>
                </div>

                {/* Quick Action Command Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full pt-3">
                  {[
                    {
                      label: '/pipeline',
                      desc: '4-Stage Scout -> Dispatcher',
                      action: () => handleSendChat('/pipeline https://example.com Architect zero-telemetry VPC automation node'),
                      color: 'text-pink-300',
                    },
                    {
                      label: '/scout',
                      desc: 'SSRF-Hardened URL Recon',
                      action: () => handleSendChat('/scout https://example.com'),
                      color: 'text-sky-300',
                    },
                    {
                      label: '/cycle',
                      desc: 'Run Autonomous Heartbeat',
                      action: () => handleSendChat('/cycle'),
                      color: 'text-emerald-300',
                    },
                    {
                      label: '/council',
                      desc: 'Local Multi-Persona Triage',
                      action: () => handleSendChat('/council Deploy isolated Ollama vLLM cluster for private code synthesis'),
                      color: 'text-amber-300',
                    },
                    {
                      label: '/memory',
                      desc: 'Query 128-Dim Vector Store',
                      action: () => handleSendChat('/memory zero-telemetry ssrf docker'),
                      color: 'text-violet-300',
                    },
                    {
                      label: '/setup',
                      desc: 'Local LLM & Vault Config',
                      action: () => setIsSetupOpen(true),
                      color: 'text-rose-300',
                    },
                  ].map((cmd) => (
                    <button
                      key={cmd.label}
                      onClick={cmd.action}
                      className="p-3 rounded-2xl bg-slate-900/75 hover:bg-slate-800/90 border border-slate-800 hover:border-pink-500/40 text-left transition-all cursor-pointer group"
                    >
                      <span className={`font-mono text-xs font-bold block ${cmd.color} group-hover:text-white`}>
                        {cmd.label}
                      </span>
                      <span className="text-[11px] text-slate-400 block truncate mt-0.5">{cmd.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              /* ACTIVE MESSAGE STREAM */
              <div className="space-y-5 max-w-3xl w-full mx-auto py-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 text-xs leading-relaxed ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {msg.role !== 'user' && (
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-pink-500/20 to-sky-500/20 border border-pink-400/30 text-pink-300 font-bold flex items-center justify-center shrink-0 mt-0.5">
                        ✦
                      </div>
                    )}
                    <div
                      className={`p-4 rounded-2xl max-w-2xl space-y-2 ${
                        msg.role === 'user'
                          ? 'bg-pink-500/15 text-pink-50 border border-pink-400/30 ml-8'
                          : 'bg-[#121727]/95 text-slate-200 border border-slate-700/80 mr-8'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-[10px] text-slate-400 border-b border-slate-800 pb-1.5">
                        <span className="font-mono text-pink-300">
                          {msg.senderName} · {msg.modelLabel}
                        </span>
                        <span className="tabular-nums">{new Date(msg.createdAt).toLocaleTimeString()}</span>
                      </div>
                      <div className="whitespace-pre-wrap text-xs text-slate-100 leading-relaxed">{msg.content}</div>
                    </div>
                  </div>
                ))}
                {isGenerating && (
                  <div className="flex gap-3 text-xs justify-start">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-pink-500/20 to-sky-500/20 border border-pink-400/30 text-pink-300 flex items-center justify-center shrink-0">
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#121727]/90 border border-slate-700/80 text-xs text-pink-200">
                      Executing local inference & memory recall via {selectedAgent?.name}...
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}

            {/* BOTTOM FLOATING COMPOSER */}
            <div className="w-full max-w-3xl mx-auto pt-4 shrink-0">
              <div className="bg-[#121727]/95 border border-pink-500/25 rounded-2xl p-3 shadow-2xl focus-within:border-pink-400/60 transition-all space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                  <span className="text-[11px] font-mono text-pink-300/80 flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-pink-400" />
                    <span>{state.llmConfig.model} (Local Private Endpoint)</span>
                  </span>
                  <div className="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-lg border border-slate-800">
                    <button
                      onClick={() => setChatMode('chat')}
                      className={`px-2.5 py-1 rounded-md text-[11px] transition-colors cursor-pointer ${
                        chatMode === 'chat' ? 'bg-pink-500/25 text-pink-200 font-medium' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Direct Chat
                    </button>
                    <button
                      onClick={() => setChatMode('agent')}
                      className={`px-2.5 py-1 rounded-md text-[11px] transition-colors cursor-pointer ${
                        chatMode === 'agent' ? 'bg-pink-500/25 text-pink-200 font-medium' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Autonomous Agent
                    </button>
                  </div>
                </div>
                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendChat();
                      }
                    }}
                    placeholder={`Direct ${selectedAgent?.name || 'Korban'} or run /pipeline, /scout <url>, /council <proposal>, /cycle, /memory <query>...`}
                    className="flex-1 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none px-1 py-1 leading-relaxed"
                  />
                  <button
                    onClick={() => void handleSendChat()}
                    disabled={isGenerating || !chatInput.trim()}
                    className="p-2.5 rounded-xl bg-gradient-to-tr from-pink-500 to-sky-400 hover:from-pink-400 hover:to-sky-300 text-slate-950 disabled:opacity-40 transition-all cursor-pointer shrink-0"
                    title="Send Directive"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SEARCH MEMORY MODULE */}
        {activeModule === 'search' && (
          <div className="flex-1 overflow-y-auto p-6 max-w-5xl w-full mx-auto space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-pink-100">Semantic Local Vector Memory Search</h2>
              <p className="text-xs text-slate-400">
                128-dimensional zero-telemetry hash embeddings stored locally in SQLite WAL. Cross-agent knowledge recalled instantaneously.
              </p>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-pink-300/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => void handleSearchMemory(e.target.value)}
                  placeholder="Query architecture blueprints, SSRF audits, Docker specs, agent learnings..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#121727] border border-pink-500/20 text-xs text-slate-100 focus:outline-none focus:border-pink-400/60"
                />
              </div>
              {isSearchingMem && <Loader2 className="w-5 h-5 animate-spin text-pink-300 self-center" />}
            </div>
            <div className="grid gap-3">
              {memoryResults.map((mem) => (
                <div key={mem.id} className="p-4 rounded-2xl bg-[#121727] border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-pink-200">{mem.topic}</span>
                    <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                      {mem.agentId} · sim {mem.score ?? 1}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{mem.content}</p>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {mem.tags.join(' · ')} · {new Date(mem.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
              {memoryResults.length === 0 && (
                <div className="p-8 rounded-2xl bg-[#121727] border border-slate-800 text-center text-xs text-slate-400">
                  No local vector memories matched that query yet. Run a pipeline or chat directive to index new knowledge.
                </div>
              )}
            </div>
          </div>
        )}

        {/* LOCAL DISPATCH MODULE */}
        {activeModule === 'dispatch' && (
          <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
            <div className="w-full lg:w-96 border-r border-slate-800/80 flex flex-col overflow-hidden bg-[#0d1220]">
              <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-pink-100">Zero-Telemetry Local Dispatch</h2>
                  <p className="text-[11px] text-slate-400">Internal agent briefings & audit bundles</p>
                </div>
                <button
                  onClick={() => setIsComposeOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-pink-500/20 hover:bg-pink-500/30 border border-pink-400/30 text-pink-200 text-xs font-medium cursor-pointer"
                >
                  Compose
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
                {state.dispatches.map((d) => (
                  <button
                    key={d.id}
                    onClick={async () => {
                      setSelectedDispatch(d);
                      if (d.unread) {
                        await api.markDispatchRead(d.id);
                        await onRefreshState();
                      }
                    }}
                    className={`w-full text-left p-4 hover:bg-slate-800/40 transition-colors cursor-pointer space-y-1 ${
                      selectedDispatch?.id === d.id ? 'bg-pink-500/10' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-pink-200 truncate">{d.sender}</span>
                      <span className="text-slate-500 font-mono tabular-nums">{d.tag}</span>
                    </div>
                    <div className="text-xs font-medium text-slate-100 truncate">{d.subject}</div>
                    <div className="text-[11px] text-slate-400 line-clamp-2">{d.preview}</div>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {selectedDispatch ? (
                <div className="max-w-3xl space-y-4">
                  <div className="border-b border-slate-800 pb-4 space-y-1">
                    <div className="text-[11px] font-mono text-pink-300">{selectedDispatch.tag} · {selectedDispatch.direction}</div>
                    <h3 className="text-lg font-semibold text-slate-100">{selectedDispatch.subject}</h3>
                    <div className="text-xs text-slate-400">
                      From: {selectedDispatch.sender} · To: {selectedDispatch.recipient} ·{' '}
                      {new Date(selectedDispatch.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-200 leading-relaxed bg-[#121727] border border-slate-800 rounded-2xl p-5">
                    {selectedDispatch.body}
                  </pre>
                </div>
              ) : (
                <div className="text-xs text-slate-400">Select a local dispatch to inspect its payload.</div>
              )}
            </div>
          </div>
        )}

        {/* TOOLS & PIPELINE MODULE */}
        {activeModule === 'tools' && (
          <div className="flex-1 overflow-y-auto p-6 max-w-6xl w-full mx-auto space-y-6">
            <div className="grid lg:grid-cols-2 gap-6">
              {/* 4-Stage Pipeline Launcher */}
              <form onSubmit={handleRunPipeline} className="p-5 rounded-2xl bg-[#121727] border border-pink-500/20 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold text-pink-100">4-Stage Sovereign Pipeline</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    ScoutAgent → ArchitectAgent → GatekeeperAgent → DispatcherAgent
                  </p>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-slate-300 mb-1">Target Public URL (SSRF-Guarded)</label>
                    <input
                      value={pipeUrl}
                      onChange={(e) => setPipeUrl(e.target.value)}
                      placeholder="https://example.com"
                      className="w-full px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-slate-100 focus:outline-none focus:border-pink-400"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">Target Sovereign System</label>
                    <select
                      value={pipeSystem}
                      onChange={(e) => setPipeSystem(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-slate-100 focus:outline-none focus:border-pink-400"
                    >
                      {state.systems.map((sys) => (
                        <option key={sys.id} value={sys.id}>
                          {sys.name} — {sys.archetype}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">Engineering Objective</label>
                    <textarea
                      rows={3}
                      value={pipeObjective}
                      onChange={(e) => setPipeObjective(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-slate-100 focus:outline-none focus:border-pink-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isRunningPipe}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-sky-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isRunningPipe ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                    <span>{isRunningPipe ? 'Orchestrating 4 Agents...' : 'Execute 4-Stage Autonomous Pipeline'}</span>
                  </button>
                </div>
              </form>

              {/* Direct SSRF-Hardened Scout Inspector */}
              <div className="p-5 rounded-2xl bg-[#121727] border border-slate-800 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold text-sky-200">SSRF-Hardened Scout Inspector</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Test public URLs or verify blocked private/metadata targets (e.g. http://169.254.169.254).
                  </p>
                </div>
                <div className="flex gap-2">
                  <input
                    value={scoutUrl}
                    onChange={(e) => setScoutUrl(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    onClick={() => void handleRunScout()}
                    disabled={isScouting}
                    className="px-4 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    {isScouting ? 'Probing...' : 'Inspect'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <button
                    onClick={() => {
                      setScoutUrl('http://127.0.0.1:11434');
                      void handleRunScout('http://127.0.0.1:11434');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-200 cursor-pointer"
                  >
                    Test SSRF: 127.0.0.1
                  </button>
                  <button
                    onClick={() => {
                      setScoutUrl('http://169.254.169.254/latest/meta-data/');
                      void handleRunScout('http://169.254.169.254/latest/meta-data/');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-200 cursor-pointer"
                  >
                    Test SSRF: Metadata IP
                  </button>
                  <button
                    onClick={() => {
                      setScoutUrl('https://example.com');
                      void handleRunScout('https://example.com');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 cursor-pointer"
                  >
                    Test Public: example.com
                  </button>
                </div>

                {scoutReport && (
                  <div className="p-4 rounded-xl bg-[#0b0f19] border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className={scoutReport.safe ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
                        {scoutReport.safe ? 'PUBLIC ORIGIN VERIFIED' : 'BLOCKED BY SSRF FIREWALL'}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">{scoutReport.latencyMs}ms</span>
                    </div>
                    {scoutReport.blockedReason ? (
                      <p className="text-rose-200">{scoutReport.blockedReason}</p>
                    ) : (
                      <>
                        <div className="text-slate-300">
                          Status: {scoutReport.httpStatus || 'Isolated'} · Posture: {scoutReport.postureScore}/100 · Server:{' '}
                          {scoutReport.serverHeader}
                        </div>
                        <div className="text-[11px] font-mono text-sky-300">
                          Signals: {scoutReport.detectedSignals.join(' · ')}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Latest Pipeline Output */}
            {latestPipe && (
              <div className="p-5 rounded-2xl bg-[#121727] border border-pink-500/20 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-pink-100">
                      Latest Pipeline Trace · {latestPipe.id} ({latestPipe.decision})
                    </h3>
                    <p className="text-[11px] text-slate-400 font-mono">
                      Token: {latestPipe.qualificationToken} · Score: {latestPipe.qualificationScore}/100 · Provider: {latestPipe.llmProvider}
                    </p>
                  </div>
                  <button
                    onClick={() => copyText(latestPipe.id, latestPipe.architect.dockerSnippet)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === latestPipe.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copy Hardened Compose</span>
                  </button>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">{latestPipe.architect.summary}</p>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2 text-xs">
                    <div className="font-semibold text-pink-200">Gatekeeper Policy Checks</div>
                    {latestPipe.gatekeeper.checks.map((c, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-[#0b0f19] border border-slate-800 flex items-start justify-between gap-2">
                        <div>
                          <div className="text-slate-200 font-medium">{c.rule}</div>
                          <div className="text-[11px] text-slate-400">{c.note}</div>
                        </div>
                        <span className={c.passed ? 'text-emerald-400 font-mono text-[11px]' : 'text-rose-400 font-mono text-[11px]'}>
                          {c.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-sky-200">Synthesized Air-Gap Docker Blueprint</div>
                    <pre className="p-3.5 rounded-xl bg-[#070a12] border border-slate-800 text-[11px] font-mono text-slate-200 overflow-x-auto">
                      {latestPipe.architect.dockerSnippet}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* BRAIN / LOCAL MULTI-PERSONA COUNCIL */}
        {activeModule === 'brain' && (
          <div className="flex-1 overflow-y-auto p-6 max-w-5xl w-full mx-auto space-y-6">
            <form onSubmit={handleRunCouncil} className="p-5 rounded-2xl bg-[#121727] border border-pink-500/20 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-pink-100">Local Sovereign Multi-Persona Council</h2>
                <p className="text-xs text-slate-400">
                  Evaluates architecture proposals across Moat-Sentinel, ArchitectAgent, Orion, and Korban strictly locally — zero cloud LLM APIs.
                </p>
              </div>
              <textarea
                rows={3}
                value={councilProposal}
                onChange={(e) => setCouncilProposal(e.target.value)}
                placeholder="Describe an agent workflow, architecture migration, or security policy for multi-persona council review..."
                className="w-full p-3 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-pink-400"
              />
              <div className="flex items-center justify-between gap-3">
                <select
                  value={councilUrgency}
                  onChange={(e) => setCouncilUrgency(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-200"
                >
                  <option value="critical">Urgency: Critical</option>
                  <option value="high">Urgency: High</option>
                  <option value="normal">Urgency: Normal</option>
                </select>
                <button
                  type="submit"
                  disabled={isRunningCouncil || !councilProposal.trim()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-sky-400 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-50"
                >
                  {isRunningCouncil ? 'Deliberating Locally...' : 'Convene Local Council'}
                </button>
              </div>
            </form>

            <div className="space-y-4">
              {state.councilSessions.map((sess) => (
                <div key={sess.id} className="p-5 rounded-2xl bg-[#121727] border border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <div className="text-xs font-semibold text-pink-200">{sess.verdict}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{sess.proposal}</div>
                    </div>
                    <div className="text-xs font-mono text-sky-300 tabular-nums">Consensus {sess.consensusScore}%</div>
                  </div>
                  <div className="grid md:grid-cols-2 gap-3">
                    {sess.perspectives.map((p, i) => (
                      <div key={i} className="p-3 rounded-xl bg-[#0b0f19] border border-slate-800/80 space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-100">{p.persona}</span>
                          <span className="font-mono text-[10px] text-pink-300">{p.stance}</span>
                        </div>
                        <p className="text-slate-400 text-[11px] leading-relaxed">{p.analysis}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AUTONOMOUS HEARTBEAT SCHEDULE MODULE */}
        {activeModule === 'schedule' && (
          <div className="flex-1 overflow-y-auto p-6 max-w-5xl w-full mx-auto space-y-5">
            <div className="p-5 rounded-2xl bg-[#121727] border border-pink-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-pink-100">Autonomous Orchestrator Heartbeat</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Automatically picks up pending tasks, runs agents locally, indexes vector memory, and logs audit events.
                </p>
                <div className="text-[11px] font-mono text-sky-300 mt-2 tabular-nums">
                  Status: {state.engine.autopilotEnabled ? 'ARMED' : 'PAUSED'} · Interval: {state.engine.intervalSec}s · Cycles Run:{' '}
                  {state.engine.cycleCount}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={async () => {
                    await api.updateAutopilot(!state.engine.autopilotEnabled, state.engine.intervalSec);
                    await onRefreshState();
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-100 cursor-pointer"
                >
                  {state.engine.autopilotEnabled ? 'Pause Autopilot' : 'Arm Autopilot'}
                </button>
                <button
                  onClick={handleTriggerCycle}
                  disabled={isRunningCycle}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  {isRunningCycle ? 'Running...' : 'Run Cycle Now'}
                </button>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[#121727] border border-slate-800 space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Live Inter-Agent Communication Bus</h3>
              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {state.events.map((evt) => (
                  <div
                    key={evt.id}
                    className="p-3 rounded-xl bg-[#0b0f19] border border-slate-800/80 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-mono text-[11px] text-pink-300">
                        {evt.source} · {evt.type}
                      </div>
                      <div className="text-slate-200">{evt.message}</div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0 tabular-nums">
                      {new Date(evt.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SYSTEM MATRIX COMPARE MODULE */}
        {activeModule === 'compare' && (
          <div className="flex-1 overflow-y-auto p-6 max-w-6xl w-full mx-auto space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-pink-100">Three Sovereign Systems Architecture Matrix</h2>
              <p className="text-xs text-slate-400">
                Side-by-side comparison of ONVI's containerized execution systems and core autonomous modules.
              </p>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              {state.systems.map((sys) => (
                <div key={sys.id} className="p-5 rounded-2xl bg-[#121727] border border-slate-800 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono text-pink-300">{sys.domain} · {sys.containerId}</div>
                    <h3 className="text-base font-semibold text-slate-100">{sys.name}</h3>
                    <div className="text-xs text-sky-300 font-medium">{sys.archetype}</div>
                    <p className="text-xs text-slate-400 leading-relaxed">{sys.architectureSummary}</p>
                    <div className="pt-2 space-y-2">
                      {sys.coreModules.map((mod) => (
                        <div key={mod.code} className="p-2.5 rounded-xl bg-[#0b0f19] border border-slate-800/80 text-xs">
                          <div className="font-medium text-slate-200">
                            {mod.code}. {mod.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{mod.scope}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-800 text-[11px] text-slate-400">
                    Lead: <span className="text-pink-200">{sys.leadAgent}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* EXECUTABLE PLAYBOOKS (COOKBOOK) */}
        {activeModule === 'cookbook' && (
          <div className="flex-1 overflow-y-auto p-6 max-w-5xl w-full mx-auto space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-pink-100">Executable Sovereign Playbooks</h2>
              <p className="text-xs text-slate-400">One-click autonomous routines wired straight to the ONVI backend engine.</p>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {[
                {
                  title: 'Full 4-Stage Infrastructure Vault Pipeline',
                  desc: 'Runs ScoutAgent -> ArchitectAgent -> GatekeeperAgent -> DispatcherAgent targeting AgenticFlow.',
                  run: () => {
                    setActiveModule('chat');
                    void handleSendChat('/pipeline https://example.com Migrate SaaS webhooks to self-hosted LangGraph VPC');
                  },
                },
                {
                  title: 'Zero-Telemetry Security Council Audit',
                  desc: 'Convenes Moat-Sentinel, ArchitectAgent, Orion, and Korban to audit local inference boundaries.',
                  run: () => {
                    setActiveModule('chat');
                    void handleSendChat('/council Verify zero third-party telemetry and enforce air-gapped Ollama inference');
                  },
                },
                {
                  title: 'Advance Autonomous Task Queue',
                  desc: 'Triggers an immediate autonomous heartbeat cycle to synthesize deliverables for the top pending task.',
                  run: () => void handleTriggerCycle(),
                },
                {
                  title: 'Export Offline SQLite Sovereign Snapshot',
                  desc: 'Generates and downloads a portable JSON snapshot of all agents, tasks, pipelines, and notes.',
                  run: () => void handleDownloadSnapshot(),
                },
              ].map((pb) => (
                <div key={pb.title} className="p-5 rounded-2xl bg-[#121727] border border-slate-800 flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-pink-200">{pb.title}</h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{pb.desc}</p>
                  </div>
                  <button
                    onClick={pb.run}
                    className="self-start px-4 py-2 rounded-xl bg-pink-500/20 hover:bg-pink-500/30 border border-pink-400/30 text-pink-100 text-xs font-medium cursor-pointer"
                  >
                    Launch Playbook
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DEEP RECON MODULE */}
        {activeModule === 'research' && (
          <div className="flex-1 overflow-y-auto p-6 max-w-5xl w-full mx-auto space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-pink-100">Deep Technical Recon & Pipeline History</h2>
                <p className="text-xs text-slate-400">Complete audit trace of all ScoutAgent & 4-stage pipeline runs persisted in SQLite.</p>
              </div>
              <button
                onClick={() => setActiveModule('tools')}
                className="px-3.5 py-2 rounded-xl bg-pink-500/20 border border-pink-400/30 text-pink-200 text-xs font-medium cursor-pointer"
              >
                New Recon Run
              </button>
            </div>
            <div className="space-y-3">
              {state.pipelines.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl bg-[#121727] border border-slate-800 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-pink-200">{p.targetUrl}</span>
                    <span className="font-mono text-sky-300 tabular-nums">
                      {p.decision} · {p.qualificationScore}/100 · {p.qualificationToken}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{p.architect.summary}</p>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {p.llmProvider} · Audit {p.dispatcher.auditHash} · {new Date(p.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
              {state.pipelines.length === 0 && (
                <div className="p-8 rounded-2xl bg-[#121727] border border-slate-800 text-center text-xs text-slate-400">
                  No pipeline runs recorded yet. Launch one from Tools & Pipeline or run /pipeline in chat.
                </div>
              )}
            </div>
          </div>
        )}

        {/* NOTES MODULE */}
        {activeModule === 'notes' && (
          <div className="flex-1 overflow-y-auto p-6 max-w-5xl w-full mx-auto space-y-6">
            <form onSubmit={handleCreateNote} className="p-5 rounded-2xl bg-[#121727] border border-pink-500/20 space-y-3">
              <h2 className="text-sm font-semibold text-pink-100">Sovereign Architecture Notes</h2>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title..."
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-100"
                />
                <input
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value)}
                  placeholder="Category"
                  className="px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-100"
                />
              </div>
              <textarea
                rows={3}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write local architecture specs, threat models, or directives..."
                className="w-full p-3 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-100"
              />
              <button
                type="submit"
                disabled={isSavingNote || !noteTitle.trim()}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-sky-400 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                Save Local Note
              </button>
            </form>
            <div className="grid md:grid-cols-2 gap-4">
              {state.notes.map((n) => (
                <div key={n.id} className="p-4 rounded-2xl bg-[#121727] border border-slate-800 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-pink-200">{n.title}</div>
                      <div className="text-[11px] font-mono text-slate-500">{n.category}</div>
                    </div>
                    <button
                      onClick={() => void handleDeleteNote(n.id)}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer p-1"
                      title="Delete note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-300 leading-relaxed">{n.content}</pre>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TASKS MODULE */}
        {activeModule === 'tasks' && (
          <div className="flex-1 overflow-y-auto p-6 max-w-5xl w-full mx-auto space-y-6">
            <form onSubmit={handleCreateTask} className="p-5 rounded-2xl bg-[#121727] border border-pink-500/20 space-y-3">
              <h2 className="text-sm font-semibold text-pink-100">Queue Autonomous Engineering Task</h2>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Task title..."
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-100"
                />
                <select
                  value={newTaskAgent}
                  onChange={(e) => setNewTaskAgent(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-200"
                >
                  {state.agents.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  value={newTaskDesc}
                  onChange={(e) => setNewTaskDesc(e.target.value)}
                  placeholder="Task technical specification..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-100"
                />
                <select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-xs text-slate-200"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                </select>
                <button
                  type="submit"
                  disabled={!newTaskTitle.trim()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-sky-400 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  Queue Task
                </button>
              </div>
            </form>

            <div className="space-y-3">
              {state.tasks.map((task) => (
                <div
                  key={task.id}
                  className="p-4 rounded-2xl bg-[#121727] border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-100">{task.title}</span>
                      <span className="font-mono text-[10px] text-pink-300 uppercase">{task.priority}</span>
                      <span className="font-mono text-[10px] text-sky-300">{task.status}</span>
                    </div>
                    <p className="text-xs text-slate-400">{task.description}</p>
                    <div className="text-[11px] text-slate-500">
                      Assigned: {task.assignedAgent} · Project: {task.projectName}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {task.status === 'completed' ? (
                      <button
                        onClick={() => setInspectTask(task)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 text-xs font-medium cursor-pointer flex items-center gap-1.5"
                      >
                        <Code className="w-3.5 h-3.5" />
                        <span>View Artifacts</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => void handleExecuteTask(task)}
                        disabled={executingTaskId === task.id}
                        className="px-3 py-1.5 rounded-xl bg-pink-500/20 hover:bg-pink-500/30 border border-pink-400/40 text-pink-100 text-xs font-medium cursor-pointer flex items-center gap-1.5"
                      >
                        {executingTaskId === task.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>Execute Now</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* /SETUP MODAL (Local Customizable Model + Zero-Telemetry Status) */}
      {isSetupOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#111626] border border-pink-500/30 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-semibold text-pink-100">KOMMANDRA /setup — Local Private AI</h3>
                <p className="text-xs text-slate-400">Zero external providers. Connect Ollama, vLLM, llama.cpp, or LM Studio.</p>
              </div>
              <button onClick={() => setIsSetupOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLlm} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Private Local Endpoint URL (Loopback / LAN Only)</label>
                <input
                  value={llmBaseUrl}
                  onChange={(e) => setLlmBaseUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Local Model Name</label>
                <input
                  value={llmModel}
                  onChange={(e) => setLlmModel(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-slate-100 font-mono"
                />
              </div>
              {setupMessage && <div className="text-pink-200 bg-pink-500/10 border border-pink-500/20 rounded-xl p-2.5">{setupMessage}</div>}
              {llmProbe && (
                <div className="text-slate-200 bg-[#0b0f19] border border-slate-800 rounded-xl p-3 space-y-1">
                  <div className={llmProbe.reachable ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                    {llmProbe.reachable ? 'LOCAL INFERENCE SERVER REACHABLE' : 'OFFLINE DETERMINISTIC CORE ACTIVE'} ({llmProbe.latencyMs}ms)
                  </div>
                  <div className="text-[11px] text-slate-400">{llmProbe.message}</div>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleProbeLlm}
                    disabled={isProbing}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    {isProbing ? 'Probing...' : 'Test Local Endpoint'}
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="px-3 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/30 text-rose-200 cursor-pointer flex items-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Lock Vault</span>
                  </button>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-sky-400 text-slate-950 font-semibold cursor-pointer"
                >
                  Save Local Model
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COMPOSE DISPATCH MODAL */}
      {isComposeOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleSendDispatch} className="w-full max-w-md rounded-2xl bg-[#111626] border border-pink-500/30 p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-pink-100">Send Internal Agent Directive</h3>
              <button type="button" onClick={() => setIsComposeOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              value={composeRecipient}
              onChange={(e) => setComposeRecipient(e.target.value)}
              placeholder="Recipient agent..."
              className="w-full px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-slate-100"
            />
            <input
              value={composeSubject}
              onChange={(e) => setComposeSubject(e.target.value)}
              placeholder="Directive subject..."
              className="w-full px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-slate-100"
            />
            <textarea
              rows={4}
              value={composeBody}
              onChange={(e) => setComposeBody(e.target.value)}
              placeholder="Directive payload (stored strictly in local SQLite)..."
              className="w-full px-3 py-2 rounded-xl bg-[#0b0f19] border border-slate-700 text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setIsComposeOpen(false)} className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-pink-500 text-slate-950 font-semibold cursor-pointer">
                Dispatch Locally
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TASK ARTIFACT INSPECTOR MODAL */}
      {inspectTask && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-[#111626] border border-emerald-500/30 overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{inspectTask.title}</span>
                </h3>
                <p className="text-[11px] text-slate-400">Executed by {inspectTask.assignedAgent}</p>
              </div>
              <button onClick={() => setInspectTask(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {inspectTask.resultSummary && (
                <div className="p-3.5 rounded-xl bg-[#0b0f19] border border-slate-800 text-slate-200 leading-relaxed">
                  {inspectTask.resultSummary}
                </div>
              )}
              {inspectTask.deliverables?.map((d, i) => (
                <div key={i} className="p-3.5 rounded-xl bg-[#0b0f19] border border-slate-800 space-y-1">
                  <div className="font-semibold text-pink-200">{d.title}</div>
                  <p className="text-slate-300 whitespace-pre-wrap">{d.content}</p>
                </div>
              ))}
              {inspectTask.codeSnippets?.map((s, i) => (
                <div key={i} className="rounded-xl overflow-hidden border border-slate-800 bg-[#070a12]">
                  <div className="px-3 py-1.5 bg-slate-900 text-slate-400 flex justify-between items-center text-[11px] font-mono">
                    <span>{s.filename}</span>
                    <button
                      onClick={() => copyText(`${inspectTask.id}-${i}`, s.code)}
                      className="text-sky-300 hover:text-white cursor-pointer"
                    >
                      {copiedId === `${inspectTask.id}-${i}` ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="p-3 text-[11px] font-mono text-slate-200 overflow-x-auto">{s.code}</pre>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
