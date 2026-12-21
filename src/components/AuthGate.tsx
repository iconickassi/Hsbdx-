import React, { useState } from 'react';
import { Lock, ShieldCheck, Sparkles, KeyRound, Loader2, AlertTriangle } from 'lucide-react';
import { api, setSessionToken } from '../lib/api';

interface AuthGateProps {
  needsClaim: boolean;
  configuredViaEnv: boolean;
  onAuthenticated: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  needsClaim,
  configuredViaEnv,
  onAuthenticated,
}) => {
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsClaim) {
      if (passphrase.length < 8) {
        setError('Passphrase must be at least 8 characters.');
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setError('Passphrases do not match.');
        return;
      }
    } else if (!passphrase) {
      setError('Enter your Sovereign Vault passphrase.');
      return;
    }

    setSubmitting(true);
    try {
      const res = needsClaim ? await api.claimVault(passphrase) : await api.login(passphrase);
      setSessionToken(res.token);
      setPassphrase('');
      setConfirmPassphrase('');
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vault authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0f19] text-slate-100 flex items-center justify-center p-6 relative overflow-hidden">
      {/* Subtle celestial ambient radial glow matching KOMMANDRA */}
      <div
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[560px] h-[560px] rounded-full opacity-20 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(244,114,182,0.5) 0%, rgba(56,189,248,0.25) 55%, transparent 75%)' }}
      />

      <div className="w-full max-w-md relative z-10 bg-[#111626]/95 border border-pink-500/20 rounded-2xl p-8 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-pink-400 via-rose-300 to-sky-300 flex items-center justify-center text-slate-950 font-bold text-xl shadow-lg shadow-pink-500/20">
            ✦
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-light tracking-tight bg-gradient-to-r from-pink-200 via-rose-100 to-sky-200 bg-clip-text text-transparent">
              KOMMANDRA · ONVI
            </h1>
            <p className="text-xs text-slate-400">
              {needsClaim
                ? 'First-Run Sovereign Vault Initialization'
                : 'Zero-Trust Sovereign Command Control'}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#0b0f19] border border-slate-800/90 p-3.5 text-xs text-slate-300 space-y-1.5">
          <div className="flex items-center gap-2 text-pink-200 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Zero-Telemetry Local Isolation Active</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {needsClaim
              ? 'Claim this local SQLite vault with a passphrase. It is scrypt-hashed server-side and sessions stay strictly in memory.'
              : configuredViaEnv
                ? 'Vault protected via server environment secret (ONVI_ADMIN_PASSWORD). Sessions stay strictly in memory.'
                : 'Unlock your local scrypt-protected vault. Sessions stay strictly in memory with zero external call-home.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="vault-passphrase" className="block text-xs font-medium text-slate-300">
              {needsClaim ? 'Create Vault Passphrase (min 8 chars)' : 'Vault Passphrase'}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="vault-passphrase"
                type="password"
                autoComplete={needsClaim ? 'new-password' : 'current-password'}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter passphrase"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0b0f19] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-pink-400/70 transition-colors"
                required
              />
            </div>
          </div>

          {needsClaim && (
            <div className="space-y-1.5">
              <label htmlFor="vault-confirm" className="block text-xs font-medium text-slate-300">
                Confirm Passphrase
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="vault-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder="Re-enter passphrase"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0b0f19] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-pink-400/70 transition-colors"
                  required
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-950/50 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-pink-500/90 via-rose-400/90 to-sky-400/90 hover:from-pink-400 hover:to-sky-300 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying cryptographic key...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>{needsClaim ? 'Claim & Initialize Sovereign Vault' : 'Unlock KOMMANDRA Command'}</span>
              </>
            )}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
          <span>scrypt · HMAC-SHA256</span>
          <span>Local SQLite WAL</span>
        </div>
      </div>
    </div>
  );
};
