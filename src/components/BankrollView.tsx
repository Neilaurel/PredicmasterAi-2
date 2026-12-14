import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Wallet, Check, Pencil, ShieldCheck,
  LineChart as LucideLineChart, PieChart, BarChart3,
  Ticket, Loader2, RefreshCw, Target, Award
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, BarChart, Bar, Legend
} from 'recharts';
import { Bankroll, Bet, Sport, SPORT_LABELS } from '../types';
import { computeCalibrationReport } from '../utils/calibrationEngine';

interface BankrollViewProps {
  bankroll: Bankroll;
  bets: Bet[];
  isEditingBalance: boolean;
  balanceInput: string;
  setBalanceInput: (value: string) => void;
  startEditingBalance: () => void;
  handleUpdateBalance: () => void;
  verifyBetResult: (bet: Bet) => void;
  verifyAllPendingBets?: () => void;
  isVerifying: string | null;
  isVerifyingBatch?: boolean;
  updateBetStatus: (betId: string, status: 'won' | 'lost') => void;
  onUpdateClosingOdd?: (betId: string, closingOdd: number) => void;
}

export const BankrollView: React.FC<BankrollViewProps> = ({
  bankroll,
  bets,
  isEditingBalance,
  balanceInput,
  setBalanceInput,
  startEditingBalance,
  handleUpdateBalance,
  verifyBetResult,
  verifyAllPendingBets,
  isVerifying,
  isVerifyingBatch = false,
  updateBetStatus,
  onUpdateClosingOdd
}) => {
  const totalProfit = bankroll.balance - bankroll.initialBalance;
  const progressToGoal = Math.min((bankroll.balance / Math.max(1, bankroll.savingsGoal)) * 100, 100);
  const calibration = useMemo(() => computeCalibrationReport(bets), [bets]);
  const pendingCount = calibration.pendingCount;

  const chartBuckets = useMemo(
    () =>
      calibration.buckets.map((b) => ({
        name: b.label,
        Prédit: b.count > 0 ? b.avgPredictedPct : 0,
        Observé: b.count > 0 ? b.observedWinPct : 0,
        count: b.count
      })),
    [calibration.buckets]
  );

  return (
    <motion.div
      key="bankroll"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
      className="space-y-8"
      id="bankroll-view-container"
    >
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-5" id="bankroll-metrics-grid">
        <div className="bg-[#16191E] border border-orange-500/30 rounded-2xl p-6 relative group" id="bankroll-balance-card">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-white/65">Solde Principal</p>
            {!isEditingBalance && (
              <button
                type="button"
                onClick={startEditingBalance}
                className="p-1.5 text-white/65 hover:text-orange-400 hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
                id="balance-edit-trigger-btn"
                title="Modifier le solde"
                aria-label="Modifier le solde"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
          </div>
          {isEditingBalance ? (
            <div className="flex items-center gap-2" id="editing-balance-controls">
              <input
                type="number"
                value={balanceInput || ''}
                onChange={(e) => setBalanceInput(e.target.value)}
                className="bg-black/40 border border-orange-500/40 rounded-lg px-2.5 py-1 focus:outline-none focus:border-orange-500 text-2xl font-extrabold w-full font-mono tabular-nums text-white"
                autoFocus
                onKeyDown={(e) => e.key === 'Enter' && handleUpdateBalance()}
                id="balance-edit-input"
              />
              <button
                type="button"
                onClick={handleUpdateBalance}
                className="p-2 bg-orange-500 text-black hover:bg-orange-400 rounded-lg transition-colors cursor-pointer"
                id="balance-edit-confirm-btn"
                aria-label="Valider le solde"
              >
                <Check className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2" id="view-balance-controls">
              <p className="text-3xl font-extrabold font-mono tabular-nums text-orange-400">
                {bankroll.balance.toLocaleString()} {bankroll.currency}
              </p>
              <Wallet className="w-5 h-5 text-orange-400/50 shrink-0" />
            </div>
          )}
        </div>

        <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6" id="bankroll-security-card">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-white/65">Réserve Sécurité</p>
            <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums text-white">
            {bankroll.lockedBalance.toLocaleString()} {bankroll.currency}
          </p>
        </div>

        <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6" id="bankroll-profit-card">
          <p className="text-xs font-semibold text-white/65 mb-2">Profit Total</p>
          <p className={`text-3xl font-extrabold font-mono tabular-nums ${totalProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {totalProfit > 0 ? '+' : ''}{totalProfit.toLocaleString()} {bankroll.currency}
          </p>
        </div>

        <div className="bg-[#16191E] border border-white/10 rounded-2xl p-6 flex flex-col justify-between" id="bankroll-goal-card">
          <div>
            <p className="text-xs font-semibold text-white/65 mb-1">Objectif Épargne</p>
            <p className="text-xl font-extrabold font-mono tabular-nums text-white">
              {bankroll.savingsGoal.toLocaleString()} {bankroll.currency}
            </p>
          </div>
          <div className="w-full bg-white/5 h-2 rounded-full mt-3 overflow-hidden" id="goal-progress-bar-container">
            <div className="bg-orange-500 h-full transition-all duration-1000" style={{ width: `${progressToGoal}%` }} id="goal-progress-bar" />
          </div>
          <p className="text-xs text-white/55 mt-2 font-mono tabular-nums">Progression : {progressToGoal?.toFixed(1)}%</p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="bankroll-charts-row">
        <div className="lg:col-span-2 bg-[#16191E] border border-white/10 rounded-3xl p-8" id="bankroll-performance-chart-card">
          <div className="flex justify-between items-center mb-8" id="performance-chart-header">
            <div>
              <h4 className="text-xl font-black uppercase tracking-tight">Performance Bankroll</h4>
              <p className="text-white/40 text-xs uppercase font-bold tracking-widest mt-1">Évolution du solde au fil du temps</p>
            </div>
            <LucideLineChart className="w-5 h-5 text-orange-500" />
          </div>
          <div className="h-[300px] w-full min-w-0 min-h-[300px]" id="performance-chart-wrapper">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} debounce={50} initialDimension={{ width: 300, height: 300 }}>
              <AreaChart data={bankroll.balanceHistory}>
                <defs>
                  <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                <XAxis dataKey="timestamp" hide />
                <YAxis stroke="#ffffff20" fontSize={10} tickFormatter={(val) => `${val}`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#16191E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                  itemStyle={{ color: '#f97316' }}
                  labelStyle={{ display: 'none' }}
                />
                <Area type="monotone" dataKey="balance" stroke="#f97316" strokeWidth={3} fillOpacity={1} fill="url(#colorBalance)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#16191E] border border-white/10 rounded-3xl p-8 space-y-6" id="bankroll-winrate-card">
          <div className="flex justify-between items-center" id="winrate-header">
            <h4 className="text-xl font-black uppercase tracking-tight">Taux de Réussite</h4>
            <PieChart className="w-5 h-5 text-orange-500" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3" id="winrate-sports-list">
            {(Object.keys(SPORT_LABELS) as Sport[]).map((s) => {
              const sportBets = bets.filter((b) => b.sport === s && b.status !== 'pending');
              const wins = sportBets.filter((b) => b.status === 'won').length;
              const total = sportBets.length;
              const rate = total > 0 ? (wins / total) * 100 : 0;
              return (
                <div key={s} className="bg-white/5 p-3.5 rounded-2xl border border-white/5" id={`winrate-sport-row-${s}`}>
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-[10px] font-black uppercase text-white/60">{SPORT_LABELS[s].shortLabel}</span>
                    <span className="text-sm font-black font-mono tabular-nums text-orange-500">{rate.toFixed(0)}%</span>
                  </div>
                  <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-orange-500 h-full transition-all duration-1000" style={{ width: `${rate}%` }} id={`winrate-bar-${s}`} />
                  </div>
                  <p className="text-[10px] text-white/30 mt-1.5 font-bold uppercase tabular-nums">{wins} Victoires / {total} Réglés</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* CALIBRATION MATHÉMATIQUE & BACKTESTING */}
      <div className="bg-[#16191E] border border-white/10 rounded-3xl p-8 space-y-6" id="bankroll-calibration-section">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-black uppercase tracking-tight">Calibration Mathématique & Backtesting</h3>
              <p className="text-xs text-white/40 font-bold">
                Précision probabiliste (Brier / ECE), ROI réel & Closing Line Value sur {calibration.settledCount} pari(s) réglé(s)
              </p>
            </div>
          </div>
          {calibration.byTier.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {calibration.byTier.map((t) => (
                <div key={t.key} className="bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-[11px] font-mono tabular-nums">
                  <span className="text-orange-400 font-black">{t.label}</span> · {t.wins}/{t.totalBets} ({t.winRatePct}%) ·{' '}
                  <span className={t.roiPct >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                    ROI {t.roiPct >= 0 ? '+' : ''}{t.roiPct}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4 Calibration KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4" id="calibration-kpis-grid">
          <div className="bg-black/30 border border-white/5 rounded-2xl p-4">
            <p className="text-xs font-bold uppercase text-white/55 mb-1">Brier Score</p>
            <p className={`text-2xl font-black font-mono tabular-nums ${
              calibration.brierScore === null ? 'text-white/50' : calibration.brierScore <= 0.21 ? 'text-emerald-400' : 'text-orange-400'
            }`}>
              {calibration.brierScore !== null ? calibration.brierScore.toFixed(4) : 'NC'}
            </p>
            <p className="text-xs text-white/50 font-mono mt-1">
              {calibration.brierSkillScore !== null ? `Skill: ${(calibration.brierSkillScore * 100).toFixed(1)}%` : 'Cible < 0.2100'}
            </p>
          </div>

          <div className="bg-black/30 border border-white/5 rounded-2xl p-4">
            <p className="text-xs font-bold uppercase text-white/55 mb-1">ROI Réel</p>
            <p className={`text-2xl font-black font-mono tabular-nums ${calibration.roiPct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              {calibration.settledCount > 0 ? `${calibration.roiPct >= 0 ? '+' : ''}${calibration.roiPct}%` : 'NC'}
            </p>
            <p className="text-xs text-white/50 font-mono mt-1 tabular-nums">
              Misé: {calibration.totalStaked.toLocaleString()} {bankroll.currency}
            </p>
          </div>

          <div className="bg-black/30 border border-white/5 rounded-2xl p-4">
            <p className="text-xs font-bold uppercase text-white/55 mb-1">CLV Moyen / Edge</p>
            <p className="text-2xl font-black font-mono tabular-nums text-white">
              {calibration.avgClvPct !== null
                ? `${calibration.avgClvPct >= 0 ? '+' : ''}${calibration.avgClvPct}%`
                : calibration.avgEdgePct !== null
                ? `${calibration.avgEdgePct >= 0 ? '+' : ''}${calibration.avgEdgePct}%`
                : 'NC'}
            </p>
            <p className="text-xs text-white/50 font-mono mt-1">
              {calibration.avgClvPct !== null ? `CLV (${calibration.clvSampleSize} matchs)` : 'Edge moyen modèle'}
            </p>
          </div>

          <div className="bg-black/30 border border-white/5 rounded-2xl p-4">
            <p className="text-xs font-bold uppercase text-white/55 mb-1">Erreur Calibration (ECE)</p>
            <p className="text-2xl font-black font-mono tabular-nums text-orange-400">
              {calibration.ecePct !== null ? `${calibration.ecePct.toFixed(1)}%` : 'NC'}
            </p>
            <p className="text-xs text-white/50 font-mono mt-1">
              {calibration.logLoss !== null ? `Log Loss: ${calibration.logLoss.toFixed(3)}` : 'Cible < 5.0%'}
            </p>
          </div>
        </div>

        {/* Diagnosis Strip */}
        <div className="bg-white/5 border border-white/10 rounded-2xl px-4 py-3 flex items-center gap-3">
          <Award className="w-4 h-4 text-orange-400 shrink-0" />
          <p className="text-xs text-white/80 font-medium">{calibration.diagnosis}</p>
        </div>

        {/* Calibration Bar Chart */}
        {calibration.settledCount > 0 && (
          <div className="h-[240px] w-full min-w-0" id="calibration-chart-wrapper">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <BarChart data={chartBuckets}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                <XAxis dataKey="name" stroke="#ffffff50" fontSize={11} />
                <YAxis stroke="#ffffff30" fontSize={11} domain={[0, 100]} unit="%" />
                <Tooltip
                  contentStyle={{ backgroundColor: '#16191E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Prédit" fill="#f97316" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Observé" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* HISTORIQUE DES PARIS */}
      <div className="bg-[#16191E] border border-white/10 rounded-3xl overflow-hidden" id="bankroll-bets-history-table">
        <div className="p-6 border-b border-white/5 flex flex-wrap items-center justify-between gap-3" id="bets-history-header">
          <div className="flex items-center gap-3">
            <BarChart3 className="w-5 h-5 text-orange-500" />
            <h3 className="font-black uppercase tracking-widest text-sm">Historique des Paris</h3>
            {pendingCount > 0 && (
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-orange-500/15 text-orange-400 tabular-nums">
                {pendingCount} en attente
              </span>
            )}
          </div>
          {verifyAllPendingBets && pendingCount > 0 && (
            <button
              type="button"
              onClick={verifyAllPendingBets}
              disabled={isVerifyingBatch || Boolean(isVerifying)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-black text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap shrink-0 cursor-pointer"
              id="verify-all-pending-bets-btn"
            >
              {isVerifyingBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Tout vérifier (Auto)
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left" id="bets-table">
            <thead>
              <tr className="text-xs font-bold text-white/55 uppercase tracking-wider border-b border-white/5">
                <th className="px-6 py-4">Match / Type</th>
                <th className="px-6 py-4">Cote / Proba</th>
                <th className="px-6 py-4">Cote Clôture (CLV)</th>
                <th className="px-6 py-4">Mise</th>
                <th className="px-6 py-4">Statut</th>
                <th className="px-6 py-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {bets?.map((bet) => {
                const clv =
                  bet.closingOdd && bet.closingOdd > 1.01
                    ? ((bet.odd / bet.closingOdd - 1) * 100).toFixed(1)
                    : null;
                return (
                  <tr key={bet.id} className="text-sm hover:bg-white/5 transition-colors" id={`bet-row-${bet.id}`}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {bet.isCombined && <Ticket className="w-3.5 h-3.5 text-orange-500" />}
                        <span className="font-bold">{bet.matchName || bet.matchId}</span>
                        {bet.score && (
                          <span className="text-xs font-mono bg-white/10 text-white/85 px-1.5 py-0.5 rounded tabular-nums">
                            {bet.score}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/55 truncate max-w-[260px]" title={bet.prediction}>
                        {bet.prediction}
                      </p>
                    </td>
                    <td className="px-6 py-4 font-mono tabular-nums">
                      <span className="font-black text-white">@{bet.odd?.toFixed(2)}</span>
                      {typeof bet.modelProb === 'number' && (
                        <span className="block text-xs text-orange-400">
                          Modèle {(bet.modelProb * 100).toFixed(1)}%
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-mono tabular-nums">
                      {onUpdateClosingOdd ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="0.01"
                            min="1.01"
                            placeholder="Clôture"
                            defaultValue={bet.closingOdd ? bet.closingOdd.toFixed(2) : ''}
                            onBlur={(e) => {
                              const v = parseFloat(e.target.value);
                              if (Number.isFinite(v) && v > 1.01 && v !== bet.closingOdd) {
                                onUpdateClosingOdd(bet.id, v);
                              }
                            }}
                            className="w-20 bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-orange-500"
                          />
                          {clv !== null && (
                            <span className={`text-xs font-bold ${Number(clv) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                              {Number(clv) >= 0 ? `+${clv}%` : `${clv}%`}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-white/60 text-xs">{bet.closingOdd ? `@${bet.closingOdd.toFixed(2)}` : '—'}</span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-bold font-mono tabular-nums">
                      {bet.stake.toLocaleString()} {bankroll.currency}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${
                        bet.status === 'won' ? 'bg-green-400/10 text-green-400' :
                        bet.status === 'lost' ? 'bg-red-400/10 text-red-400' :
                        'bg-orange-500/10 text-orange-400'
                      }`}>
                        {bet.status === 'won' ? 'Gagné' : bet.status === 'lost' ? 'Perdu' : 'En attente'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {bet.status === 'pending' && (
                        <div className="flex gap-2" id={`bet-actions-${bet.id}`}>
                          <button
                            onClick={() => verifyBetResult(bet)}
                            disabled={isVerifying === bet.id || isVerifyingBatch}
                            className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center bg-orange-500/10 text-orange-400 rounded-lg hover:bg-orange-500 hover:text-black disabled:opacity-50 transition-colors cursor-pointer"
                            id={`verify-bet-btn-${bet.id}`}
                            title="Vérifier le résultat"
                            aria-label="Vérifier le résultat"
                          >
                            {isVerifying === bet.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => updateBetStatus(bet.id, 'won')}
                            className="min-w-[32px] min-h-[32px] px-2.5 inline-flex items-center justify-center bg-emerald-500/15 text-emerald-400 rounded-lg hover:bg-emerald-500 hover:text-black font-black text-xs transition-colors cursor-pointer"
                            id={`mark-bet-won-btn-${bet.id}`}
                            title="Win (W)"
                            aria-label="Marquer Gagné (W)"
                          >
                            W
                          </button>
                          <button
                            onClick={() => updateBetStatus(bet.id, 'lost')}
                            className="min-w-[32px] min-h-[32px] px-2.5 inline-flex items-center justify-center bg-red-500/15 text-red-400 rounded-lg hover:bg-red-500 hover:text-black font-black text-xs transition-colors cursor-pointer"
                            id={`mark-bet-lost-btn-${bet.id}`}
                            title="Lost (L)"
                            aria-label="Marquer Perdu (L)"
                          >
                            L
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
};
