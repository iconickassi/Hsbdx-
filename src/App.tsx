import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ExecutiveDashboard, type ExecutiveTab } from './components/ExecutiveDashboard';
import { KommandraWorkstation } from './components/KommandraWorkstation';
import { api, getSessionToken, setSessionToken } from './lib/api';
import type { OnviFullState } from './types/onvi';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [needsClaim, setNeedsClaim] = useState(false);
  const [configuredViaEnv, setConfiguredViaEnv] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [state, setState] = useState<OnviFullState | null>(null);
  const [viewMode, setViewMode] = useState<'workstation' | 'executive'>('workstation');
  const [executiveTab, setExecutiveTab] = useState<ExecutiveTab>('command-centre');
  const [sseConnected, setSseConnected] = useState(false);

  const checkAuthStatus = useCallback(async () => {
    try {
      const status = await api.getAuthStatus();
      setNeedsClaim(status.needsClaim);
      setConfiguredViaEnv(status.configuredViaEnv);
    } catch {
      // ignore initial boot transient
    } finally {
      setBooting(false);
    }
  }, []);

  const refreshState = useCallback(async () => {
    if (!getSessionToken()) return;
    try {
      const full = await api.getFullState();
      setState(full);
    } catch {
      setAuthenticated(false);
      setSessionToken(null);
      setState(null);
    }
  }, []);

  useEffect(() => {
    void checkAuthStatus();
  }, [checkAuthStatus]);

  // Connect authenticated single-use SSE stream for real-time agent events
  useEffect(() => {
    if (!authenticated) {
      setSseConnected(false);
      return;
    }

    let es: EventSource | null = null;
    let cancelled = false;

    const connectStream = async () => {
      try {
        await refreshState();
        const { ticket } = await api.getStreamTicket();
        if (cancelled) return;
        es = new EventSource(`/api/stream?ticket=${encodeURIComponent(ticket)}`);
        es.addEventListener('connected', () => setSseConnected(true));
        es.addEventListener('event', () => {
          void refreshState();
        });
        es.addEventListener('state_changed', () => {
          void refreshState();
        });
        es.onerror = () => {
          setSseConnected(false);
        };
      } catch {
        setSseConnected(false);
      }
    };

    void connectStream();

    // Gentle local polling fallback every 15s
    const interval = setInterval(() => {
      void refreshState();
    }, 15_000);

    return () => {
      cancelled = true;
      clearInterval(interval);
      es?.close();
    };
  }, [authenticated, refreshState]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore logout error
    }
    setSessionToken(null);
    setAuthenticated(false);
    setState(null);
    await checkAuthStatus();
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#0b0f19] text-pink-200 flex items-center justify-center gap-3 text-xs font-mono">
        <Loader2 className="w-4 h-4 animate-spin text-pink-400" />
        <span>Booting ONVI Zero-Telemetry Sovereign Vault...</span>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <AuthGate
        needsClaim={needsClaim}
        configuredViaEnv={configuredViaEnv}
        onAuthenticated={() => setAuthenticated(true)}
      />
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-[#0b0f19] text-pink-200 flex items-center justify-center gap-3 text-xs font-mono">
        <Loader2 className="w-4 h-4 animate-spin text-pink-400" />
        <span>Hydrating ONVI Autonomous Agent Mesh & Local SQLite Memory...</span>
      </div>
    );
  }

  if (viewMode === 'workstation') {
    return (
      <KommandraWorkstation
        state={state}
        sseConnected={sseConnected}
        onRefreshState={refreshState}
        onOpenExecutive={(tab) => {
          if (tab) setExecutiveTab(tab as ExecutiveTab);
          setViewMode('executive');
        }}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <ExecutiveDashboard
      state={state}
      initialTab={executiveTab}
      sseConnected={sseConnected}
      onRefreshState={refreshState}
      onOpenWorkstation={() => setViewMode('workstation')}
      onLogout={handleLogout}
    />
  );
}
