import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, Filter, Target, Plus, CheckCircle, Bell, BellOff, X
} from 'lucide-react';
import { motion } from 'motion/react';
import { ValueBetScanItem, AnalysisResult, Bankroll, CouponItem, SPORT_LABELS } from '../types';

interface ValueBetScannerProps {
  analyses: AnalysisResult[];
  bankroll: Bankroll;
  onAddToCoupon?: (item: CouponItem) => void;
  onRefreshScans?: () => void;
  liveAlerts?: ValueBetScanItem[];
  onClearAlerts?: () => void;
}

const ALERTS_PREF_KEY = 'smartpick_live_alerts_enabled';

export const ValueBetScanner: React.FC<ValueBetScannerProps> = React.memo(({
  analyses,
  bankroll,
  onAddToCoupon,
  liveAlerts = [],
  onClearAlerts
}) => {
  const [minEV, setMinEV] = useState<number>(1.0);
  const [selectedTier, setSelectedTier] = useState<'ALL' | 'TIER_1' | 'TIER_2' | 'TIER_3'>('ALL');
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ALERTS_PREF_KEY) === '1' &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'denied' && notificationsEnabled) {
      setNotificationsEnabled(false);
    }
  }, [notificationsEnabled]);

  const handleToggleBrowserAlerts = async () => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      try { localStorage.setItem(ALERTS_PREF_KEY, '0'); } catch {}
      return;
    }
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'granted') {
      setNotificationsEnabled(true);
      try { localStorage.setItem(ALERTS_PREF_KEY, '1'); } catch {}
      return;
    }
    if (Notification.permission !== 'denied') {
      const perm = await Notification.requestPermission();
      const granted = perm === 'granted';
      setNotificationsEnabled(granted);
      try { localStorage.setItem(ALERTS_PREF_KEY, granted ? '1' : '0'); } catch {}
    }
  };

  const allValueBets = React.useMemo(() => {
    const list: ValueBetScanItem[] = [];
    analyses.forEach(a => {
      if (a.valueBetScans && a.valueBetScans.length > 0) {
        list.push(...a.valueBetScans);
      }
    });
    return list.sort((a, b) => b.expectedValue - a.expectedValue);
  }, [analyses]);

  const filteredValueBets = React.useMemo(() => {
    return allValueBets.filter(item => {
      if (item.expectedValue < minEV) return false;
      if (selectedTier !== 'ALL') {
        const itemTier = item.tier ? `TIER_${item.tier}` : item.riskLevel;
        if (itemTier !== selectedTier && item.riskLevel !== selectedTier) return false;
      }
      return true;
    });
  }, [allValueBets, minEV, selectedTier]);

  const handleAddBetToCoupon = (bet: ValueBetScanItem) => {
    if (!onAddToCoupon) return;
    const item: CouponItem = {
      match: {
        homeTeam: bet.matchName.split(' vs ')[0] || bet.matchName,
        awayTeam: bet.matchName.split(' vs ')[1] || '',
        competition: bet.competition,
        date: new Date(bet.timestamp).toLocaleDateString('fr-FR'),
        timestamp: bet.timestamp,
        odds: { home: bet.bookmakerOdd, away: bet.bookmakerOdd }
      },
      prediction: {
        id: bet.id,
        matchName: bet.matchName,
        sport: bet.sport,
        type: bet.market,
        period: bet.period,
        scope: bet.scope,
        line: bet.line,
        odd: bet.bookmakerOdd,
        confidence: bet.confidence,
        reasoning: bet.reasoning,
        isValueBet: true,
        edge: bet.expectedValue,
        edgeNoVig: bet.expectedValue,
        tier: bet.tier,
        kellyStakePercent: bet.kellyFractionStake
      }
    };
    onAddToCoupon(item);
    setAddedIds(prev => new Set(prev).add(bet.id));
  };

  const supportsNotifications = typeof Notification !== 'undefined';

  return (
    <div className="max-w-6xl mx-auto space-y-8" id="value-bet-scanner-container">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-[#111827] border border-white/10 p-6 rounded-3xl shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500 flex items-center justify-center text-black font-black shadow-lg shadow-emerald-500/20 shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black uppercase italic tracking-tight text-white">
                Scanner Value Bets Totaux (Over/Under)
              </h2>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                EDGE NO-VIG &gt; 0%
              </span>
            </div>
            <p className="text-xs text-white/50 mt-1">
              Paris simples Over/Under (Communs & Individuels) ayant validé le filtre Bi-Bases (10m + 6m Lieu) et la Double Validation. Combinés strictement interdits.
            </p>
          </div>
        </div>

        {supportsNotifications && (
          <button
            onClick={handleToggleBrowserAlerts}
            disabled={Notification.permission === 'denied'}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 border transition-all whitespace-nowrap shrink-0 ${
              notificationsEnabled
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : Notification.permission === 'denied'
                ? 'bg-white/5 border-white/10 text-white/30 cursor-not-allowed'
                : 'bg-white/5 border-white/10 text-white/80 hover:border-emerald-500/40 hover:text-emerald-300'
            }`}
            title={
              Notification.permission === 'denied'
                ? 'Notifications bloquées par le navigateur'
                : 'Recevoir une alerte navigateur dès qu’un +EV >= 2% est détecté'
            }
          >
            {notificationsEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            <span>
              {notificationsEnabled
                ? 'Alertes Live Actives'
                : Notification.permission === 'denied'
                ? 'Alertes Bloquées'
                : 'Activer Alertes Live'}
            </span>
          </button>
        )}
      </div>

      {/* Live Alerts Highlight Panel */}
      {liveAlerts.length > 0 && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-400">
              <Bell className="w-4 h-4" />
              <span className="text-xs font-black uppercase tracking-wider">
                Alertes Value Bets Récentes ({liveAlerts.length})
              </span>
            </div>
            {onClearAlerts && (
              <button
                onClick={onClearAlerts}
                className="text-[10px] font-bold uppercase text-white/60 hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <X className="w-3 h-3" /> Effacer
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {liveAlerts.slice(0, 4).map((alert) => {
              const isAdded = addedIds.has(alert.id);
              return (
                <div
                  key={alert.id}
                  className="bg-[#111827] border border-emerald-500/25 rounded-xl p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-emerald-400 tabular-nums">
                        +{alert.expectedValue.toFixed(1)}% EV
                      </span>
                      <span className="text-[10px] font-mono text-white/60 tabular-nums">
                        @{alert.bookmakerOdd.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-xs font-black text-white truncate mt-1">{alert.matchName}</p>
                    <p className="text-[11px] font-bold text-orange-400 truncate">{alert.market}</p>
                  </div>
                  <button
                    onClick={() => handleAddBetToCoupon(alert)}
                    disabled={isAdded}
                    className={`w-full py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                      isAdded
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-emerald-500 text-black hover:bg-emerald-400'
                    }`}
                  >
                    {isAdded ? 'Ajouté' : 'Ajouter au Ticket'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-[#111827]/80 border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-xs text-white/60">
            <Filter className="w-4 h-4 text-orange-400" />
            <span className="font-bold uppercase tracking-wider text-[10px]">Edge No-Vig Min :</span>
          </div>
          <div className="flex gap-1.5">
            {[0.5, 1.0, 3.0, 5.0].map(val => (
              <button
                key={val}
                onClick={() => setMinEV(val)}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                  minEV === val 
                    ? 'bg-emerald-500 text-black' 
                    : 'bg-white/5 text-white/40 hover:text-white'
                }`}
              >
                +{val}%
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase font-bold text-white/40">Palier :</span>
          <div className="flex gap-1">
            {([
              { id: 'ALL', label: 'Tous' },
              { id: 'TIER_1', label: 'Tier 1' },
              { id: 'TIER_2', label: 'Tier 2' },
              { id: 'TIER_3', label: 'Tier 3' }
            ] as const).map(tier => (
              <button
                key={tier.id}
                onClick={() => setSelectedTier(tier.id)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                  selectedTier === tier.id
                    ? 'bg-white/20 text-white border border-white/30'
                    : 'text-white/30 hover:text-white/70'
                }`}
              >
                {tier.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Value Bets Grid */}
      {filteredValueBets.length === 0 ? (
        <div className="bg-[#111827] border border-white/10 rounded-3xl p-12 text-center space-y-4">
          <Target className="w-12 h-12 text-white/20 mx-auto" />
          <h3 className="text-lg font-black uppercase tracking-wider text-white/80">
            Aucune opportunité Totaux +EV au-dessus de +{minEV}%
          </h3>
          <p className="text-xs text-white/40 max-w-md mx-auto">
            Analysez de nouveaux matchs avec des cotes appariées Over/Under ou abaissez le seuil d'Edge No-Vig minimal.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredValueBets.map(bet => {
            const isAdded = addedIds.has(bet.id);
            const sportLabel = SPORT_LABELS[bet.sport]?.shortLabel || bet.sport;
            const idealStake = Math.round((bankroll.balance * (bet.kellyFractionStake || 1)) / 100);
            return (
              <motion.div
                key={bet.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-[#111827] border border-white/10 hover:border-emerald-500/30 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-xl transition-all group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-white/5 text-white/60 uppercase">
                      {sportLabel} · {bet.competition}
                    </span>
                    <span className="text-xs font-black font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      Edge : +{bet.expectedValue.toFixed(1)}%
                    </span>
                  </div>

                  <h4 className="text-sm font-black text-white group-hover:text-emerald-400 transition-colors">
                    {bet.matchName}
                  </h4>
                  <div className="flex items-center gap-2 mt-1">
                    <p className="text-xs font-bold text-orange-400">
                      {bet.market}
                    </p>
                    {bet.tier ? (
                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 border border-orange-500/30">
                        Tier {bet.tier}
                      </span>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-4 bg-black/40 p-3 rounded-xl border border-white/5 text-center">
                    <div>
                      <span className="text-[9px] uppercase font-bold text-white/40 block">Cote</span>
                      <span className="text-sm font-black font-mono text-white">
                        @{bet.bookmakerOdd.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] uppercase font-bold text-white/40 block">Fair</span>
                      <span className="text-sm font-black font-mono text-emerald-400">
                        @{bet.fairOdd.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] uppercase font-bold text-white/40 block">Proba</span>
                      <span className="text-sm font-black font-mono text-orange-400">
                        {bet.confidence}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-white/60 mt-3 pt-3 border-t border-white/5">
                    <span className="text-[10px] uppercase font-bold">Kelly 1/4 :</span>
                    <span className="font-mono font-bold text-white">
                      {bet.kellyFractionStake}% ({idealStake.toLocaleString()} {bankroll.currency || '€'})
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => handleAddBetToCoupon(bet)}
                  disabled={isAdded}
                  className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                    isAdded
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-emerald-500 hover:bg-emerald-600 text-black shadow-lg shadow-emerald-500/20'
                  }`}
                >
                  {isAdded ? (
                    <>
                      <CheckCircle className="w-3.5 h-3.5" />
                      Ajouté au Ticket
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      Ajouter au Ticket
                    </>
                  )}
                </button>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
});
