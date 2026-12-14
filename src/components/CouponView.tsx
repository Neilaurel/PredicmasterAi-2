import React from 'react';
import { motion } from 'motion/react';
import {
  Zap, Ticket, Calendar, Activity, Trash2,
  ShieldCheck, CheckCircle2, Save, Loader2, AlertCircle
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { CouponItem, Bankroll, SPORT_LABELS } from '../types';

interface CouponViewProps {
  coupon: CouponItem[];
  bankroll: Bankroll;
  isAnalyzingCombo: boolean;
  comboAnalysis: string | null;
  removeFromCoupon: (id: string) => void;
  calculateIdealStake: (confidence: number, odd: number) => number;
  formatLocalTime: (timestamp: number) => string;
  handleManualComboAnalysis: () => void;
  placeCouponBet: () => void;
  saveCoupon: () => void;
}

export const CouponView: React.FC<CouponViewProps> = ({
  coupon,
  bankroll,
  isAnalyzingCombo,
  comboAnalysis,
  removeFromCoupon,
  calculateIdealStake,
  formatLocalTime,
  handleManualComboAnalysis,
  placeCouponBet,
  saveCoupon,
}) => {
  const totalSingleStakes = coupon.reduce(
    (acc, item) => acc + calculateIdealStake(item.prediction.confidence, item.prediction.odd),
    0
  );
  const expectedReturn = coupon.reduce(
    (acc, item) =>
      acc + calculateIdealStake(item.prediction.confidence, item.prediction.odd) * item.prediction.odd,
    0
  );
  const avgOdd = coupon.length > 0
    ? coupon.reduce((acc, item) => acc + item.prediction.odd, 0) / coupon.length
    : 0;
  const avgConfidence = coupon.length > 0
    ? Math.round(coupon.reduce((acc, item) => acc + item.prediction.confidence, 0) / coupon.length)
    : 0;

  return (
    <motion.div
      key="coupon"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="max-w-4xl mx-auto space-y-8"
      id="coupon-view-container"
    >
      <div className="flex flex-wrap justify-between items-end gap-4" id="coupon-header">
        <div className="flex items-center gap-4">
          <div>
            <h2 className="text-3xl font-black uppercase italic tracking-tighter" id="coupon-title">
              Ticket Totaux (Paris Simples)
            </h2>
            <p className="text-[11px] text-white/40 font-bold uppercase tracking-wider mt-1">
              Protocole Strict Totals-Only · Chaque sélection Over/Under est jouée en pari simple (combinés interdits)
            </p>
          </div>
          {coupon.length >= 1 && (
            <button
              onClick={handleManualComboAnalysis}
              disabled={isAnalyzingCombo}
              className="flex items-center gap-2 bg-white/5 border border-white/10 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all text-white/70"
              id="verify-coherence-btn"
            >
              {isAnalyzingCombo ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3 text-orange-500" />}
              {isAnalyzingCombo ? 'Audit...' : 'Auditer les Sélections'}
            </button>
          )}
        </div>
        <div className="flex items-center gap-4" id="coupon-header-stats">
          <div className="text-right">
            <p className="text-[10px] font-black text-white/40 uppercase">Cote Moyenne</p>
            <p className="text-2xl font-black text-orange-500">
              @{avgOdd.toFixed(2)}
            </p>
          </div>
          <div className="w-px h-10 bg-white/10" />
          <div className="text-right">
            <p className="text-[10px] font-black text-white/40 uppercase">Sélections</p>
            <p className="text-2xl font-black text-white/80">{coupon.length}</p>
          </div>
        </div>
      </div>

      {coupon.length >= 2 && (
        <div className="bg-orange-500/10 border border-orange-500/20 rounded-2xl p-4 flex items-center gap-3 text-xs text-orange-300">
          <AlertCircle className="w-4 h-4 text-orange-400 shrink-0" />
          <span>
            Mode Paris Simples actif : vos {coupon.length} sélections Over/Under sont conservées en tickets indépendants pour éviter la dilution d'Edge des combinés.
          </span>
        </div>
      )}

      {comboAnalysis && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-orange-500/5 border border-orange-500/20 rounded-3xl p-6"
          id="combo-analysis-box"
        >
          <div className="flex items-center gap-2 mb-4">
            <Zap className="w-4 h-4 text-orange-500" />
            <h3 className="font-black uppercase text-[10px] tracking-[0.2em] text-white/80">
              AUDIT DE NON-CORRÉLATION & EDGE TOTAUX
            </h3>
          </div>
          <div className="prose prose-invert prose-sm max-w-none prose-p:text-white/70 prose-strong:text-orange-500 text-xs markdown-body">
            <ReactMarkdown>{comboAnalysis}</ReactMarkdown>
          </div>
        </motion.div>
      )}

      {coupon.length === 0 ? (
        <div className="text-center py-20 bg-white/5 rounded-3xl border border-dashed border-white/10" id="empty-coupon-fallback">
          <Ticket className="w-12 h-12 text-white/10 mx-auto mb-4" />
          <p className="text-white/40 font-bold">Votre ticket de paris simples est vide.</p>
        </div>
      ) : (
        <div className="space-y-4" id="coupon-items-list">
          {coupon.map((item) => {
            const singleStake = calculateIdealStake(item.prediction.confidence, item.prediction.odd);
            const sportLabel = SPORT_LABELS[item.prediction.sport]?.shortLabel || item.prediction.sport;
            return (
              <div
                key={item.prediction.id}
                className="bg-[#16191E] border border-white/10 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                id={`coupon-item-${item.prediction.id}`}
              >
                <div>
                  <p className="text-[10px] font-black text-orange-500 uppercase mb-1">
                    {sportLabel} · {item.match?.competition || "Compétition"}
                  </p>
                  <h4 className="font-black text-lg">
                    {item.match?.homeTeam || "Domicile"} vs {item.match?.awayTeam || "Extérieur"}
                  </h4>
                  <div className="flex items-center gap-2 text-[10px] text-white/40 font-bold uppercase mb-1">
                    <Calendar className="w-3 h-3" /> {item.match?.date || "--/--/----"}
                    <Activity className="w-3 h-3 ml-2" /> {formatLocalTime(item.match?.timestamp || 0)}
                  </div>
                  <p className="text-sm text-emerald-400 font-bold">{item.prediction.type}</p>
                </div>
                <div className="flex items-center gap-5">
                  <div className="text-right">
                    <p className="text-[10px] font-black text-white/40 uppercase">Cote</p>
                    <p className="text-xl font-black">@{item.prediction.odd?.toFixed(2)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-black text-white/40 uppercase">Proba</p>
                    <p className="text-xl font-black text-orange-500">{item.prediction.confidence}%</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-black text-white/40 uppercase">Mise Kelly</p>
                    <p className="text-sm font-black text-white">{singleStake} {bankroll.currency}</p>
                  </div>
                  <button
                    onClick={() => removeFromCoupon(item.prediction.id)}
                    className="text-white/20 hover:text-red-500 transition-colors"
                    id={`remove-coupon-item-${item.prediction.id}`}
                    title="Retirer du ticket"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            );
          })}

          <div className="bg-white/5 border border-white/10 rounded-3xl p-6 flex flex-col md:flex-row items-center justify-between gap-6" id="combined-stats-row">
            <div className="flex items-center gap-4">
              <div className="p-4 rounded-2xl bg-emerald-500/10 text-emerald-400">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <div>
                <p className="text-[10px] font-black text-white/40 uppercase">Gestion de Risque</p>
                <p className="text-xl font-black uppercase italic text-emerald-400">Paris Simples Indépendants</p>
              </div>
            </div>
            <div className="flex items-center gap-8">
              <div className="text-center">
                <p className="text-[10px] font-black text-white/40 uppercase">Proba Moyenne</p>
                <p className="text-2xl font-black text-white">{avgConfidence}%</p>
              </div>
              <div className="text-center">
                <p className="text-[10px] font-black text-white/40 uppercase">Exposition Totale</p>
                <p className="text-2xl font-black text-orange-400">
                  {totalSingleStakes.toLocaleString()} {bankroll.currency}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-orange-500 rounded-3xl p-8 text-black mt-8" id="kelly-stake-row">
            <div className="flex justify-between items-end mb-6">
              <div>
                <p className="text-[10px] font-black uppercase mb-1">Total Mises Suggérées (Kelly 1/4)</p>
                <p className="text-4xl font-black">{totalSingleStakes.toLocaleString()} {bankroll.currency}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-black uppercase mb-1">Retour Brut Potentiel</p>
                <p className="text-4xl font-black">{Math.round(expectedReturn).toLocaleString()} {bankroll.currency}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                onClick={placeCouponBet}
                className="w-full bg-black text-white py-4 rounded-2xl font-black uppercase tracking-widest hover:bg-black/80 transition-all flex items-center justify-center gap-2"
                id="place-coupon-bet-btn"
              >
                <CheckCircle2 className="w-5 h-5" /> Valider les Paris Simples
              </button>
              <button
                onClick={saveCoupon}
                className="w-full bg-black/10 text-black py-4 rounded-2xl font-black uppercase tracking-widest hover:bg-black/20 transition-all flex items-center justify-center gap-2"
                id="save-coupon-btn"
              >
                <Save className="w-5 h-5" /> Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
