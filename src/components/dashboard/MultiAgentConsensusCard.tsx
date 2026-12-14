import React from 'react';
import { 
  ShieldCheck, AlertTriangle, 
  CheckCircle2, TrendingUp, HelpCircle, Scale
} from 'lucide-react';
import { MultiAgentConsensus } from '../../types';

interface MultiAgentConsensusCardProps {
  consensus?: MultiAgentConsensus;
  onSelectPick?: (pick: string) => void;
}

export const MultiAgentConsensusCard: React.FC<MultiAgentConsensusCardProps> = React.memo(({
  consensus,
  onSelectPick
}) => {
  if (!consensus || !consensus.agents || consensus.agents.length === 0) return null;

  const getStatusBadge = (status: MultiAgentConsensus['consensusStatus']) => {
    switch (status) {
      case 'UNANIME':
        return {
          label: 'Accord Unanime',
          color: 'text-emerald-400',
          icon: CheckCircle2
        };
      case 'MAJORITAIRE':
        return {
          label: 'Tendance Majoritaire',
          color: 'text-orange-400',
          icon: ShieldCheck
        };
      case 'ALERTE_PIÈGE':
        return {
          label: 'Risque de Piège Identifié',
          color: 'text-rose-400',
          icon: AlertTriangle
        };
      case 'DIVISÉ':
      default:
        return {
          label: 'Signaux Contrastés',
          color: 'text-amber-400',
          icon: HelpCircle
        };
    }
  };

  const statusBadge = getStatusBadge(consensus.consensusStatus);
  const StatusIcon = statusBadge.icon;

  return (
    <div className="bg-[#12151B] border border-white/10 rounded-2xl p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-white/70">
            <Scale className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-white">
              Synthèse Stratégique & Gestion des Risques
            </h3>
            <p className="text-xs text-white/50 mt-0.5">
              Confrontation croisée : Modélisation mathématique · Dynamique tactique · Cote bookmaker
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto text-xs">
          <span className="text-white/40 font-mono">
            Convergence : <strong className="text-white font-bold">{consensus.overallAgreement}%</strong>
          </span>
          <span aria-hidden="true" className="text-white/20">·</span>
          <span className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px] ${statusBadge.color}`}>
            <StatusIcon className="w-3.5 h-3.5" />
            {statusBadge.label}
          </span>
        </div>
      </div>

      {/* Synthesis Summary */}
      <div className="bg-black/40 border border-white/5 rounded-xl p-4 mb-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl text-xs">
          <span className="text-[10px] font-mono uppercase tracking-wider text-orange-400 block">
            Lecture d'ensemble
          </span>
          <p className="text-white/80 leading-relaxed font-normal">
            {consensus.synthesis}
          </p>
        </div>

        {consensus.finalSharedPick && (
          <div className="flex items-center gap-3 bg-white/5 px-3 py-2 rounded-lg border border-white/10 shrink-0">
            <div>
              <span className="text-[9px] font-mono uppercase text-white/40 block">Sélection consensuelle</span>
              <span className="text-xs font-bold text-emerald-400">
                {consensus.finalSharedPick}
              </span>
            </div>
            {onSelectPick && (
              <button
                onClick={() => onSelectPick(consensus.finalSharedPick)}
                className="px-2.5 py-1 bg-white/10 hover:bg-orange-500 hover:text-black text-white text-[10px] font-bold uppercase tracking-wider rounded transition-colors cursor-pointer"
              >
                Retenir
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3 Perspectives */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {consensus.agents.map((agent, idx) => {
          const isQuant = agent.role === 'QUANT_STATISTICIAN';
          const isScout = agent.role === 'SCOUT_TACTICAL';

          const roleTitle = isQuant 
            ? 'Angle Statistique' 
            : isScout 
            ? 'Angle Tactique & Effectif' 
            : 'Angle Marché & Cotes';

          return (
            <div 
              key={idx}
              className="bg-black/30 border border-white/5 rounded-xl p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-white tracking-tight">
                    {roleTitle}
                  </span>
                  <span className="text-[10px] font-mono text-white/40">
                    {agent.confidence}% certitude
                  </span>
                </div>

                <p className="text-xs text-white/70 leading-relaxed mb-3">
                  {agent.keyArgument || agent.verdict}
                </p>
              </div>

              <div className="pt-2.5 border-t border-white/5 flex items-center justify-between text-[11px]">
                <span className="text-white/40">Recommandation :</span>
                <span className="font-bold text-white font-mono">{agent.marketPick}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
