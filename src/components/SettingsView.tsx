import React, { useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  LogOut, ShieldCheck, Zap, Flame, Cpu,
  Loader2, Save, AlertCircle, Activity, RefreshCw, RotateCcw, Clock
} from 'lucide-react';
import { Bankroll } from '../types';
import { auth } from '../firebase';
import type { QuotaSnapshot } from '../utils/quotaAndRateLimit';

interface SettingsViewProps {
  user: {
    photoURL?: string | null;
    displayName?: string | null;
    email?: string | null;
  } | null;
  bankroll: Bankroll;
  updateBankroll: (newBankroll: Bankroll) => void;
  primaryModel: string;
  updatePrimaryModel: (modelId: string) => void;
  isExportUnlocked: boolean;
  setIsExportUnlocked: (unlocked: boolean) => void;
  exportPassword: string;
  setExportPassword: (password: string) => void;
  exportError: string | null;
  setExportError: (error: string | null) => void;
  handleExportCode: () => void;
  isExporting: boolean;
  handleLogout: () => void;
  handleLogin?: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  collecte_search: 'Collecte Web (Search)',
  structuration_json: 'Structuration JSON',
  rapport_final: 'Rapport Final',
  rattrapage: 'Rattrapage Ciblé',
  chat_assistant: 'Assistant IA',
  explore_upcoming: 'Explorer Matchs',
  coupon_auto: 'Coupon Auto',
  bet_verify: 'Vérification Paris',
  autre: 'Autres requêtes'
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  bankroll,
  updateBankroll,
  primaryModel,
  updatePrimaryModel,
  isExportUnlocked,
  setIsExportUnlocked,
  exportPassword,
  setExportPassword,
  exportError,
  setExportError,
  handleExportCode,
  isExporting,
  handleLogout,
  handleLogin
}) => {
  const [quota, setQuota] = useState<QuotaSnapshot | null>(null);
  const [isLoadingQuota, setIsLoadingQuota] = useState(false);
  const [isVerifyingExport, setIsVerifyingExport] = useState(false);
  const [limitDrafts, setLimitDrafts] = useState<Record<string, number>>({});
  const [savingModelLimit, setSavingModelLimit] = useState<string | null>(null);

  const fetchQuota = useCallback(async () => {
    setIsLoadingQuota(true);
    try {
      const res = await fetch('/api/gemini/quota');
      if (res.ok) {
        const data: QuotaSnapshot = await res.json();
        setQuota(data);
        setLimitDrafts((prev) => {
          const next = { ...prev };
          data.models.forEach((m) => {
            if (next[m.model] === undefined) {
              next[m.model] = m.dailyLimit;
            }
          });
          return next;
        });
      }
    } catch {
      // ignore transient telemetry failure
    } finally {
      setIsLoadingQuota(false);
    }
  }, []);

  useEffect(() => {
    fetchQuota();
    const interval = setInterval(fetchQuota, 15000);
    return () => clearInterval(interval);
  }, [fetchQuota]);

  const handleSaveModelLimit = async (model: string) => {
    const newLimit = Number(limitDrafts[model]);
    if (!Number.isFinite(newLimit) || newLimit < 1) return;
    setSavingModelLimit(model);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken().catch(() => null);
        if (token) headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch('/api/gemini/quota/limits', {
        method: 'POST',
        headers,
        body: JSON.stringify({ model, dailyLimit: Math.round(newLimit) })
      });
      if (res.ok) {
        const updated: QuotaSnapshot = await res.json();
        setQuota(updated);
      }
    } finally {
      setSavingModelLimit(null);
    }
  };

  const handleResetQuota = async () => {
    setIsLoadingQuota(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken().catch(() => null);
        if (token) headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch('/api/gemini/quota/reset', {
        method: 'POST',
        headers,
        body: JSON.stringify({ clearCooldowns: true })
      });
      if (res.ok) {
        setQuota(await res.json());
      }
    } finally {
      setIsLoadingQuota(false);
    }
  };

  const handleVerifyExportAccess = async () => {
    setIsVerifyingExport(true);
    setExportError(null);
    try {
      let authHeader: Record<string, string> = {};
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken();
        authHeader = { Authorization: `Bearer ${token}` };
      }
      const res = await fetch('/api/admin/export-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({ passcode: exportPassword })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.authorized) {
        setIsExportUnlocked(true);
        setExportError(null);
      } else {
        setExportError(data.error || 'Authentification requise pour déverrouiller l’export.');
      }
    } catch {
      setExportError('Impossible de vérifier l’autorisation serveur.');
    } finally {
      setIsVerifyingExport(false);
    }
  };

  const categoryEntries = quota
    ? Object.entries(quota.byCategory).sort((a, b) => (b[1].requests + b[1].cacheHits) - (a[1].requests + a[1].cacheHits))
    : [];

  return (
    <motion.div
      key="settings"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-3xl mx-auto space-y-8"
      id="settings-view-container"
    >
      <h2 className="text-3xl font-black uppercase italic tracking-tighter" id="settings-title">
        Configuration
      </h2>

      {/* COMPTE */}
      <div className="bg-[#16191E] border border-white/10 rounded-3xl p-8" id="settings-account-card">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-black uppercase tracking-tight">Compte</h3>
          {user ? (
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 text-red-500 font-black uppercase text-xs hover:bg-red-500/10 px-3 py-1.5 rounded-full transition-all"
              id="settings-logout-btn"
            >
              <LogOut className="w-4 h-4" /> Déconnexion
            </button>
          ) : handleLogin ? (
            <button
              onClick={handleLogin}
              className="flex items-center gap-2 bg-orange-500 text-black font-black uppercase text-xs hover:bg-orange-400 px-4 py-2 rounded-full transition-all"
              id="settings-login-btn"
            >
              Connexion Google
            </button>
          ) : null}
        </div>
        {user ? (
          <div className="flex items-center gap-4 p-4 bg-white/5 rounded-2xl border border-white/5" id="settings-user-info">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt=""
                className="w-12 h-12 rounded-full border border-white/10"
                referrerPolicy="no-referrer"
                id="settings-user-avatar"
              />
            ) : (
              <div className="w-12 h-12 rounded-full border border-white/10 bg-orange-500/20 text-orange-400 flex items-center justify-center font-black">
                {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <p className="font-black" id="settings-user-name">{user.displayName || 'Utilisateur'}</p>
              <p className="text-xs text-white/40 font-bold" id="settings-user-email">{user.email}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-4 p-4 bg-white/5 rounded-2xl border border-white/5" id="settings-guest-info">
            <div className="w-12 h-12 rounded-full border border-orange-500/30 bg-orange-500/15 text-orange-400 flex items-center justify-center font-black">
              G
            </div>
            <div>
              <p className="font-black" id="settings-user-name">Mode Invité (Local)</p>
              <p className="text-xs text-white/40 font-bold" id="settings-user-email">
                Données enregistrées localement dans votre navigateur
              </p>
            </div>
          </div>
        )}
      </div>

      {/* SUIVI DU QUOTA MODELE & CONSOMMATION IA */}
      <div className="bg-[#16191E] border border-white/10 rounded-3xl p-8 space-y-6" id="settings-quota-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-black uppercase tracking-tight">Suivi du Quota Modèle IA</h3>
              <p className="text-[11px] text-white/40 font-bold">
                Consommation temps réel (Jour UTC : {quota?.dayUtc || new Date().toISOString().slice(0, 10)}) · Cache actif : {quota?.cacheEntriesCount ?? 0} entrées
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchQuota}
              disabled={isLoadingQuota}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black uppercase tracking-wider text-white/80 transition-all whitespace-nowrap shrink-0"
              id="refresh-quota-btn"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingQuota ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
            <button
              type="button"
              onClick={handleResetQuota}
              disabled={isLoadingQuota}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-red-500/15 border border-white/10 hover:border-red-500/30 text-[10px] font-black uppercase tracking-wider text-white/70 hover:text-red-300 transition-all whitespace-nowrap shrink-0"
              id="reset-quota-btn"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser
            </button>
          </div>
        </div>

        {/* KPI Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" id="quota-summary-kpis">
          <div className="bg-black/30 border border-white/5 rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase text-white/40 mb-1">Requêtes Utilisées</p>
            <p className="text-2xl font-black font-mono tabular-nums text-white">
              {quota?.totalRequestsToday ?? 0}
              <span className="text-xs text-white/40 font-bold"> / {quota?.totalDailyCapacity ?? 40}</span>
            </p>
          </div>
          <div className="bg-black/30 border border-white/5 rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase text-white/40 mb-1">Quota Restant</p>
            <p className="text-2xl font-black font-mono tabular-nums text-emerald-400">
              {quota?.totalRemainingToday ?? 40}
            </p>
          </div>
          <div className="bg-black/30 border border-white/5 rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase text-white/40 mb-1">Économie Cache</p>
            <p className="text-2xl font-black font-mono tabular-nums text-orange-400">
              {quota?.cacheSavingsPercent ?? 0}%
              <span className="text-xs text-white/40 font-bold ml-1">({quota?.totalCacheHitsToday ?? 0})</span>
            </p>
          </div>
          <div className="bg-black/30 border border-white/5 rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase text-white/40 mb-1">Tokens Consommés</p>
            <p className="text-2xl font-black font-mono tabular-nums text-white">
              {(quota?.totalTokensToday ?? 0).toLocaleString('fr-FR')}
            </p>
          </div>
        </div>

        {/* Per-model breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="quota-models-breakdown">
          {(quota?.models || []).map((m) => {
            const pctRemaining = m.dailyLimit > 0 ? Math.max(0, Math.min(100, (m.remainingToday / m.dailyLimit) * 100)) : 0;
            const barColor =
              pctRemaining <= 15 ? 'bg-red-500' : pctRemaining <= 40 ? 'bg-amber-400' : 'bg-emerald-500';
            return (
              <div key={m.model} className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-3" id={`quota-model-${m.model}`}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wide text-white">{m.label}</p>
                    <p className="text-[10px] font-mono text-white/40">{m.model}</p>
                  </div>
                  {m.cooldownRemainingSeconds > 0 ? (
                    <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-red-400 bg-red-500/10 border border-red-500/30 px-2 py-1 rounded-lg">
                      <Clock className="w-3 h-3" /> Cooldown {m.cooldownRemainingSeconds}s
                    </span>
                  ) : (
                    <span className="text-xs font-mono font-black tabular-nums text-emerald-400">
                      {m.remainingToday} restants
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex justify-between text-[10px] font-mono text-white/50 mb-1 tabular-nums">
                    <span>{m.requestsToday} / {m.dailyLimit} RPD</span>
                    <span>{m.rpmCurrent} / {m.rpmLimit} RPM</span>
                  </div>
                  <div className="w-full h-2 bg-black/50 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${Math.min(100, m.usagePercent)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-[10px] font-mono tabular-nums">
                  <div className="bg-black/30 rounded-lg p-2">
                    <span className="text-white/40 block text-[9px] uppercase">Tokens</span>
                    <span className="text-white font-bold">{m.totalTokensToday.toLocaleString('fr-FR')}</span>
                  </div>
                  <div className="bg-black/30 rounded-lg p-2">
                    <span className="text-white/40 block text-[9px] uppercase">Cache Hits</span>
                    <span className="text-orange-400 font-bold">{m.cacheHitsToday} ({m.cacheSavePercent}%)</span>
                  </div>
                  <div className="bg-black/30 rounded-lg p-2">
                    <span className="text-white/40 block text-[9px] uppercase">Erreurs 429</span>
                    <span className={m.errors429Today > 0 ? 'text-red-400 font-bold' : 'text-white/60 font-bold'}>
                      {m.errors429Today}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                  <label className="text-[10px] uppercase font-bold text-white/40 shrink-0">Limite/jour :</label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={limitDrafts[m.model] ?? m.dailyLimit}
                    onChange={(e) => setLimitDrafts((prev) => ({ ...prev, [m.model]: Number(e.target.value) }))}
                    className="w-20 bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-xs font-mono text-white focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveModelLimit(m.model)}
                    disabled={savingModelLimit === m.model}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-orange-500 hover:text-black text-[10px] font-black uppercase transition-all"
                  >
                    {savingModelLimit === m.model ? '...' : 'Appliquer'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Category Usage Breakdown */}
        {categoryEntries.length > 0 && (
          <div className="pt-4 border-t border-white/5 space-y-2" id="quota-category-breakdown">
            <p className="text-[10px] font-black uppercase text-white/40 tracking-wider">Répartition par Fonction</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {categoryEntries.map(([cat, stats]) => (
                <div key={cat} className="flex items-center justify-between bg-black/30 border border-white/5 rounded-xl px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-white/80">{CATEGORY_LABELS[cat] || cat}</span>
                  <span className="font-mono text-[11px] tabular-nums text-white/60">
                    <strong className="text-white">{stats.requests}</strong> req ·{' '}
                    <span className="text-emerald-400">{stats.cacheHits} cache</span> ·{' '}
                    <span className="text-white/40">{stats.totalTokens.toLocaleString('fr-FR')} tok</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* CONFIGURATION BANKROLL & MODÈLE */}
      <div className="bg-[#16191E] border border-white/10 rounded-3xl p-8 space-y-6" id="settings-config-card">
        <div>
          <label className="text-[10px] font-black uppercase text-white/40 mb-2 block">Profil de Risque</label>
          <div className="grid grid-cols-3 gap-4" id="risk-profile-options">
            <button
              onClick={() => updateBankroll({ ...bankroll, riskProfile: 'conservative' })}
              className={`p-4 rounded-2xl border flex flex-col items-center gap-2 transition-all ${
                bankroll.riskProfile === 'conservative' ? 'bg-green-500 border-green-500 text-black' : 'border-white/10 text-white/40 hover:border-white/30'
              }`}
              id="risk-conservative-btn"
            >
              <ShieldCheck className="w-6 h-6" />
              <span className="text-[10px] font-bold uppercase">Prudent</span>
            </button>
            <button
              onClick={() => updateBankroll({ ...bankroll, riskProfile: 'balanced' })}
              className={`p-4 rounded-2xl border flex flex-col items-center gap-2 transition-all ${
                bankroll.riskProfile === 'balanced' ? 'bg-orange-500 border-orange-500 text-black' : 'border-white/10 text-white/40 hover:border-white/30'
              }`}
              id="risk-balanced-btn"
            >
              <Zap className="w-6 h-6" />
              <span className="text-[10px] font-bold uppercase">Équilibré</span>
            </button>
            <button
              onClick={() => updateBankroll({ ...bankroll, riskProfile: 'aggressive' })}
              className={`p-4 rounded-2xl border flex flex-col items-center gap-2 transition-all ${
                bankroll.riskProfile === 'aggressive' ? 'bg-red-500 border-red-500 text-black' : 'border-white/10 text-white/40 hover:border-white/30'
              }`}
              id="risk-aggressive-btn"
            >
              <Flame className="w-6 h-6" />
              <span className="text-[10px] font-bold uppercase">Agressif</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6" id="settings-balance-goal-inputs">
          <div>
            <label className="text-[10px] font-black uppercase text-white/40 mb-2 block">Devise</label>
            <select
              value={bankroll.currency || '€'}
              onChange={(e) => updateBankroll({ ...bankroll, currency: e.target.value })}
              className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:outline-none focus:border-orange-500 text-sm font-bold text-white"
              id="settings-currency-select"
            >
              <option value="€" className="bg-[#16191E] text-white">€ (Euro)</option>
              <option value="$" className="bg-[#16191E] text-white">$ (Dollar)</option>
              <option value="£" className="bg-[#16191E] text-white">£ (Livre)</option>
              <option value="CFA" className="bg-[#16191E] text-white">CFA (Franc CFA)</option>
              <option value="CHF" className="bg-[#16191E] text-white">CHF (Franc Suisse)</option>
              <option value="CAD" className="bg-[#16191E] text-white">CAD ($ Canadien)</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-black uppercase text-white/40 mb-2 block">Solde Principal ({bankroll.currency || '€'})</label>
            <input
              type="number"
              value={bankroll.balance ?? 0}
              onChange={(e) => updateBankroll({ ...bankroll, balance: Number(e.target.value) })}
              className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:outline-none focus:border-orange-500 text-sm font-mono tabular-nums"
              id="settings-balance-input"
            />
          </div>
          <div>
            <label className="text-[10px] font-black uppercase text-white/40 mb-2 block">Objectif Épargne ({bankroll.currency || '€'})</label>
            <input
              type="number"
              value={bankroll.savingsGoal ?? 0}
              onChange={(e) => updateBankroll({ ...bankroll, savingsGoal: Number(e.target.value) })}
              className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:outline-none focus:border-orange-500 text-sm font-mono tabular-nums"
              id="settings-goal-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6" id="settings-target-confidence-inputs">
          <div>
            <label className="text-[10px] font-black uppercase text-white/40 mb-2 block">Cote Visée (Simple Totaux)</label>
            <input
              type="number"
              step="0.1"
              value={bankroll.dailyTargetOdd ?? 0}
              onChange={(e) => updateBankroll({ ...bankroll, dailyTargetOdd: Number(e.target.value) })}
              className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:outline-none focus:border-orange-500 text-sm font-mono tabular-nums"
              id="settings-target-odd-input"
            />
          </div>
          <div>
            <label className="text-[10px] font-black uppercase text-white/40 mb-2 block">Confiance Min Alerte (%)</label>
            <input
              type="number"
              value={bankroll.minConfidence ?? 0}
              onChange={(e) => updateBankroll({ ...bankroll, minConfidence: Number(e.target.value) })}
              className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:outline-none focus:border-orange-500 text-sm font-mono tabular-nums"
              id="settings-min-confidence-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6" id="settings-locked-adaptive-inputs">
          <div>
            <label className="text-[10px] font-black uppercase text-white/40 mb-2 block">Réserve Sécurité ({bankroll.currency})</label>
            <input
              type="number"
              value={bankroll.lockedBalance ?? 0}
              onChange={(e) => updateBankroll({ ...bankroll, lockedBalance: Number(e.target.value) })}
              className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:outline-none focus:border-orange-500 text-sm font-mono tabular-nums"
              id="settings-locked-balance-input"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={() => updateBankroll({ ...bankroll, adaptiveMode: !bankroll.adaptiveMode })}
              className={`w-full p-3 rounded-xl border text-[10px] font-black uppercase transition-all ${
                bankroll.adaptiveMode ? 'bg-orange-500 border-orange-500 text-black' : 'border-white/10 text-white/40'
              }`}
              id="settings-adaptive-mode-toggle"
            >
              IA Adaptative: {bankroll.adaptiveMode ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* CONFIGURATION IA */}
        <div className="mt-8 pt-8 border-t border-white/5" id="ai-model-configuration-section">
          <h4 className="flex items-center gap-2 text-xs font-black uppercase text-white tracking-widest mb-4">
            <Cpu className="w-4 h-4 text-orange-500" />
            Sélection du Modèle d'Analyse IA
          </h4>
          <p className="text-[10px] text-white/40 mb-6 leading-relaxed">
            En cas de dépassement de quota (erreur 429) sur un modèle, le serveur bascule automatiquement sur le modèle de secours tout en mettant à jour vos compteurs ci-dessus.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="ai-models-grid">
            {[
              { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', desc: 'Modèle principal nouvelle génération pour la collecte Grounding et l\'audit Totals-Only.', tag: 'Principal' },
              { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash Lite', desc: 'Modèle de secours rapide pour préserver vos quotas.', tag: 'Économique' }
            ].map((m) => {
              const isSelected = primaryModel === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updatePrimaryModel(m.id)}
                  className={`relative p-4 rounded-2xl text-left border transition-colors duration-200 cursor-pointer ${
                    isSelected
                      ? 'border-orange-500 bg-orange-500/10 text-white'
                      : 'border-white/10 bg-white/5 hover:border-white/25 text-white/80'
                  }`}
                  id={`model-select-btn-${m.id}`}
                >
                  <div className="flex justify-between items-center mb-2 gap-2">
                    <h5 className="font-bold text-sm text-white">{m.name}</h5>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                      isSelected ? 'bg-orange-500 text-black font-bold' : 'bg-white/10 text-white/65'
                    }`}>
                      {m.tag}
                    </span>
                  </div>
                  <p className={`text-xs leading-relaxed ${isSelected ? 'text-white/80' : 'text-white/55'}`}>
                    {m.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SÉCURITÉ & EXPORT (Vérifié serveur / Firebase Auth — zéro mot de passe côté client) */}
      <div className="bg-[#16191E] border border-white/10 rounded-3xl p-8" id="settings-security-card">
        <div className="flex items-center gap-3 mb-6">
          <ShieldCheck className="w-6 h-6 text-orange-500" />
          <h3 className="text-xl font-black uppercase tracking-tight">Sécurité & Export</h3>
        </div>

        <div className="space-y-6" id="settings-export-controls">
          <div className="p-6 bg-white/5 rounded-2xl border border-white/5">
            <p className="text-xs font-bold text-white/60 mb-4">
              L'exportation du code source nécessite une authentification Google active ou une validation par variable serveur (<code className="font-mono text-white/80">EXPORT_PASSCODE</code>).
            </p>

            <div className="flex flex-col gap-4">
              {!user && !isExportUnlocked && (
                <input
                  type="password"
                  value={exportPassword || ''}
                  onChange={(e) => setExportPassword(e.target.value)}
                  placeholder="Code serveur optionnel (EXPORT_PASSCODE)"
                  className="w-full bg-black/20 border border-white/10 rounded-xl py-3 px-4 focus:outline-none focus:border-orange-500/50 text-sm"
                  id="settings-export-password-input"
                />
              )}

              {exportError && (
                <p className="text-red-400 text-[10px] font-bold uppercase" id="settings-export-error-msg">{exportError}</p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {!user && !isExportUnlocked && (
                  <button
                    type="button"
                    onClick={handleVerifyExportAccess}
                    disabled={isVerifyingExport}
                    className="bg-white/10 hover:bg-white/20 text-white py-4 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all flex items-center justify-center gap-2"
                    id="settings-unlock-export-btn"
                  >
                    {isVerifyingExport ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    Vérifier l'accès
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportCode}
                  disabled={isExporting || (!user && !isExportUnlocked)}
                  className="bg-white text-black py-4 rounded-xl font-black uppercase text-[10px] tracking-widest hover:bg-white/90 disabled:opacity-40 transition-all flex items-center justify-center gap-2 sm:col-span-1"
                  id="settings-export-zip-btn"
                >
                  {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Exporter (.ZIP)
                </button>
              </div>
            </div>
          </div>

          <div className="p-4 bg-orange-500/10 border border-orange-500/20 rounded-xl" id="settings-export-warning">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
              <p className="text-[10px] text-orange-500/80 font-bold leading-relaxed">
                Protection active : aucune clé API ni mot de passe n'est stocké dans le bundle navigateur. Les proxies Gemini et exports sensibles sont contrôlés côté serveur.
              </p>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
