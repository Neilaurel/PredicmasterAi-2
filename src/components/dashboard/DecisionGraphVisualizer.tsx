import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Database, ShieldCheck, Zap, Calculator, Users, Trophy,
  ArrowRight, Activity
} from 'lucide-react';
import { AnalysisResult, SPORT_LABELS } from '../../types';

interface DecisionGraphVisualizerProps {
  result: AnalysisResult;
}

export const DecisionGraphVisualizer: React.FC<DecisionGraphVisualizerProps> = ({ result }) => {
  const [activeNodeId, setActiveNodeId] = useState<string>('math-engine');

  const quant = result.quantitativeData;
  const audit = result.complianceAudit;
  const q2 = result.quantifiedContext;
  const consensus = result.multiAgentConsensus;
  const valueBets = result.valueBetScans || [];
  const sportMeta = SPORT_LABELS[result.sport] || SPORT_LABELS.football;

  const base10Main = result.base10Stats?.TR || result.base10Stats?.S12;
  const base6Main = result.base6VenueStats?.TR || result.base6VenueStats?.S12;
  const lambdaTotal10 = base10Main
    ? base10Main.lambdaTotal
    : (quant?.homeLambdaFinal || 0) + (quant?.awayLambdaFinal || 0);
  const lambdaTotal6 = base6Main?.lambdaTotal ?? lambdaTotal10;

  const homeMatchesCount = result.recentMatches?.home?.length || 0;
  const awayMatchesCount = result.recentMatches?.away?.length || 0;
  const homeVenueCount = result.venueMatches?.home?.length || 0;
  const awayVenueCount = result.venueMatches?.away?.length || 0;

  const nodes = [
    {
      id: 'data-ingestion',
      stepNumber: '01',
      title: 'Collecte Bi-Bases',
      subtitle: '10m Consécutifs + 6m Lieu',
      icon: Database,
      status: 'success' as const,
      badge: `${homeMatchesCount + awayMatchesCount} + ${homeVenueCount + awayVenueCount} Matchs`,
      metrics: [
        { label: 'Base 10m Dom/Ext', value: `${homeMatchesCount}/10 · ${awayMatchesCount}/10` },
        { label: 'Base 6m Lieu/Surf.', value: `${homeVenueCount}/6 · ${awayVenueCount}/6` },
        { label: 'Sources Web', value: `${result.sources?.length || 0} vérifiées` }
      ],
      description: 'Collecte stricte des 10 derniers matchs officiels consécutifs et des 6 derniers matchs Domicile/Extérieur (ou même surface au Tennis) via Google Search Tooling avec URLs vérifiées.'
    },
    {
      id: 'quality-audit',
      stepNumber: '02',
      title: 'Audit Zéro-Hallucination',
      subtitle: 'Contrôle Périodes & N/A',
      icon: ShieldCheck,
      status: audit?.isCompliant ? ('success' as const) : ('warning' as const),
      badge: `Score Audit : ${audit?.score ?? 100}%`,
      metrics: [
        { label: 'Conformité', value: audit?.isCompliant ? 'Strictement Conforme' : 'Ajustements Requis' },
        { label: 'Périodes', value: sportMeta.periodLabels.join(' / ') },
        { label: 'Cotes O/U', value: result.totalsOdds?.length ? `${result.totalsOdds.length} paires O/U` : 'Indisponibles' }
      ],
      description: 'Vérification stricte des sommes par période (1M+2M=TM). Les scores de mi-temps manquants restent marqués N/A et sont exclus des moyennes de mi-temps (zéro FT/2).'
    },
    {
      id: 'contextual-signals',
      stepNumber: '03',
      title: 'Grille Qualitatif Q²',
      subtitle: 'Facteurs Chiffrés Uniquement',
      icon: Zap,
      status: 'success' as const,
      badge: q2 ? `Q² : ${q2.q2Passed}/${q2.q2Total}` : 'Contexte Chiffré',
      metrics: [
        { label: 'Repos Dom vs Ext', value: `${q2?.restHoursHome ?? 'NC'}h vs ${q2?.restHoursAway ?? 'NC'}h` },
        { label: 'Absences % G+A', value: `${q2?.absencesHomePctGa ?? 'NC'}% / ${q2?.absencesAwayPctGa ?? 'NC'}%` },
        { label: 'xG Dom / Ext', value: `${q2?.homeXG ?? 'NC'} / ${q2?.awayXG ?? 'NC'}` }
      ],
      description: 'Zéro prose qualitative non chiffrée : évaluation des xG/xGA, % G+A des absents, statut gardien, heures de repos exactes, charge 14j/30j et distance de déplacement.'
    },
    {
      id: 'math-engine',
      stepNumber: '04',
      title: 'Moteur Totaux 0.5/0.5',
      subtitle: sportMeta.modelMethod === 'FCD_CONV_NEGBIN' ? 'FCD + Convolution + NegBin' : 'Loi Normale Analytique CDF',
      icon: Calculator,
      status: 'success' as const,
      badge: `λ Tot : ${lambdaTotal10.toFixed(2)} (${lambdaTotal6.toFixed(2)})`,
      metrics: [
        { label: 'λ Total Base 10m', value: `${lambdaTotal10.toFixed(2)} ${sportMeta.unitLabel.toLowerCase()}` },
        { label: 'λ Total Base 6m', value: `${lambdaTotal6.toFixed(2)} ${sportMeta.unitLabel.toLowerCase()}` },
        { label: 'Méthode Active', value: sportMeta.modelMethod === 'FCD_CONV_NEGBIN' ? 'FCD + NegBin' : 'Normale CDF' }
      ],
      description: 'Croisement équipondéré (0.5 / 0.5) Attaque vs Défense sans poids arbitraire. Double validation mathématique entre probabilité empirique/normale et modèle paramétrique.'
    },
    {
      id: 'agent-consensus',
      stepNumber: '05',
      title: 'Consensus Multi-Angles',
      subtitle: 'Statistique · Contexte · No-Vig',
      icon: Users,
      status: 'success' as const,
      badge: `Accord : ${consensus?.overallAgreement ?? 80}%`,
      metrics: [
        { label: 'Statut Consensus', value: consensus?.consensusStatus || 'MAJORITAIRE' },
        { label: 'Multiplicateur', value: `x${(consensus?.recommendedStakeMultiplier ?? 1).toFixed(2)}` },
        { label: 'Sélection Totaux', value: consensus?.finalSharedPick || 'NO BET' }
      ],
      description: 'Validation croisée sur les seuls marchés Over/Under Communs et Individuels : cohérence Bi-Bases, absence d’artefact et alignement avec les cotes sharp.'
    },
    {
      id: 'value-bet-filter',
      stepNumber: '06',
      title: 'Filtre Strict No-Vig',
      subtitle: 'Cote ≥ 1.25 · Edge No-Vig > 0%',
      icon: Trophy,
      status: 'success' as const,
      badge: valueBets.length > 0 ? `${valueBets.length} Totaux Qualifiés` : 'NO BET Strict',
      metrics: [
        { label: 'Seuil Cote', value: '≥ 1.25' },
        { label: 'Validation', value: 'Bi-Bases 10m & 6m' },
        { label: 'Plafond Mise', value: 'Kelly/4 ≤ 3.0%' }
      ],
      description: 'Retrait de la marge bookmaker (devigging Over/Under apparié). Rejet automatique de tout palier hors protocole (1X2, BTTS, Handicap, Score Exact, Combinés).'
    }
  ];

  const activeNode = nodes.find((n) => n.id === activeNodeId) || nodes[3];

  return (
    <div className="bg-[#16191E] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6" id="decision-graph-visualizer">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/5">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-mono font-bold mb-2">
            <Activity className="w-3.5 h-3.5" />
            <span>GRAPH ENGINEERING · PIPELINE TOTALS-ONLY</span>
          </div>
          <h3 className="text-xl font-black text-white uppercase italic tracking-tight">
            Pipeline Quantitatif Over / Under
          </h3>
          <p className="text-xs text-white/50 font-bold mt-1">
            Visualisation interactive des 6 nœuds de décision Totaux pour {sportMeta.label}.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
        {nodes.map((node, index) => {
          const Icon = node.icon;
          const isActive = node.id === activeNodeId;

          return (
            <button
              key={node.id}
              onClick={() => setActiveNodeId(node.id)}
              className={`relative flex flex-col p-4 rounded-2xl border text-left transition-all duration-200 group cursor-pointer ${
                isActive
                  ? 'bg-orange-500/10 border-orange-500 text-white shadow-[0_0_20px_rgba(249,115,22,0.15)] scale-[1.02]'
                  : 'bg-black/30 border-white/5 text-white/60 hover:border-white/20 hover:bg-black/50 hover:text-white'
              }`}
            >
              {index < nodes.length - 1 && (
                <div className="hidden lg:block absolute -right-3 top-1/2 -translate-y-1/2 z-10">
                  <ArrowRight className={`w-3.5 h-3.5 ${isActive ? 'text-orange-500' : 'text-white/20'}`} />
                </div>
              )}

              <div className="flex items-center justify-between mb-3">
                <span className={`text-[10px] font-mono font-black ${isActive ? 'text-orange-400' : 'text-white/30'}`}>
                  NŒUD {node.stepNumber}
                </span>
                <Icon className={`w-4 h-4 ${isActive ? 'text-orange-400' : 'text-white/40 group-hover:text-white'}`} />
              </div>

              <h4 className="text-xs font-black uppercase tracking-tight line-clamp-1 mb-1">{node.title}</h4>
              <p className="text-[10px] font-medium text-white/40 line-clamp-1 mb-3">{node.subtitle}</p>

              <div className="mt-auto pt-2 border-t border-white/5">
                <span
                  className={`inline-block text-[9px] font-mono font-bold px-2 py-0.5 rounded-full truncate max-w-full ${
                    isActive ? 'bg-orange-500 text-black font-black' : 'bg-white/5 text-white/60'
                  }`}
                >
                  {node.badge}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeNode.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.15 }}
          className="bg-black/40 border border-orange-500/20 rounded-2xl p-6 relative overflow-hidden"
        >
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="space-y-3 flex-1">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-orange-500 text-black font-black">
                  <activeNode.icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-black text-orange-400">
                      NŒUD {activeNode.stepNumber} DU DAG
                    </span>
                    <span className="text-white/20">·</span>
                    <span className="text-xs font-mono text-white/50">{activeNode.subtitle}</span>
                  </div>
                  <h4 className="text-lg font-black text-white uppercase tracking-tight">{activeNode.title}</h4>
                </div>
              </div>

              <p className="text-xs text-white/70 font-medium leading-relaxed max-w-3xl">{activeNode.description}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:w-auto w-full">
              {activeNode.metrics.map((m, idx) => (
                <div key={idx} className="bg-white/5 border border-white/5 rounded-xl p-3 text-center min-w-[120px]">
                  <span className="text-[10px] font-mono uppercase text-white/40 block mb-1">{m.label}</span>
                  <span className="text-xs font-mono font-bold text-orange-300 block">{m.value}</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
