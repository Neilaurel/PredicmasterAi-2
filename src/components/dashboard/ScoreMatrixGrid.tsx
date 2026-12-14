import React, { useState } from 'react';
import { Table, Info } from 'lucide-react';

interface ScoreMatrixGridProps {
  scoreMatrix?: number[][];
  homeTeam: string;
  awayTeam: string;
  sport: string;
}

export const ScoreMatrixGrid: React.FC<ScoreMatrixGridProps> = React.memo(({
  scoreMatrix,
  homeTeam,
  awayTeam,
  sport
}) => {
  const [hoveredCell, setHoveredCell] = useState<{ h: number; a: number; prob: number } | null>(null);

  if (!scoreMatrix || scoreMatrix.length === 0) return null;

  // Find max probability to normalize colors
  let maxP = 0.01;
  for (let i = 0; i < scoreMatrix.length; i++) {
    for (let j = 0; j < (scoreMatrix[i]?.length || 0); j++) {
      if (scoreMatrix[i][j] > maxP) maxP = scoreMatrix[i][j];
    }
  }

  // Dimension limited to 6x6 for dense visual clarity (0 to 5 goals)
  const size = Math.min(6, scoreMatrix.length);

  return (
    <div className="bg-[#111827] border border-white/10 rounded-2xl p-5 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Table className="w-4 h-4 text-orange-400" />
          <h3 className="text-xs font-black uppercase tracking-wider text-white">
            Matrice des Probabilités de Scores Exacts (Dixon-Coles Heatmap)
          </h3>
        </div>
        <span className="text-[10px] text-white/40 font-mono">
          Axes : {homeTeam} (Lignes) x {awayTeam} (Colonnes)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-center border-collapse">
          <thead>
            <tr>
              <th className="p-1 text-[9px] font-black text-white/30 border border-white/5 bg-black/40">
                {homeTeam.slice(0, 3).toUpperCase()} \ {awayTeam.slice(0, 3).toUpperCase()}
              </th>
              {Array.from({ length: size }).map((_, j) => (
                <th key={j} className="p-1.5 text-[10px] font-mono font-bold text-white/60 border border-white/5 bg-black/30">
                  {j}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: size }).map((_, i) => (
              <tr key={i}>
                <td className="p-1.5 text-[10px] font-mono font-bold text-white/60 border border-white/5 bg-black/30">
                  {i}
                </td>
                {Array.from({ length: size }).map((_, j) => {
                  const prob = scoreMatrix[i]?.[j] ?? 0;
                  const intensity = Math.min(1, prob / maxP);
                  const isWinnerH = i > j;
                  const isDraw = i === j;
                  const isWinnerA = i < j;

                  const isHovered = hoveredCell?.h === i && hoveredCell?.a === j;

                  return (
                    <td
                      key={j}
                      onMouseEnter={() => setHoveredCell({ h: i, a: j, prob })}
                      onMouseLeave={() => setHoveredCell(null)}
                      className={`p-2 border border-white/5 cursor-pointer transition-all ${
                        isHovered ? 'ring-2 ring-orange-500 scale-105 z-10' : ''
                      }`}
                      style={{
                        backgroundColor: prob > 0 
                          ? isWinnerH 
                            ? `rgba(249, 115, 22, ${0.08 + intensity * 0.55})`
                            : isDraw
                            ? `rgba(168, 85, 247, ${0.08 + intensity * 0.55})`
                            : `rgba(59, 130, 246, ${0.08 + intensity * 0.55})`
                          : 'transparent'
                      }}
                    >
                      <div className="font-mono font-bold text-[11px] text-white">
                        {prob.toFixed(1)}%
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Heatmap Legend & Tooltip detail */}
      <div className="mt-4 pt-3 border-t border-white/5 flex flex-wrap items-center justify-between gap-3 text-[10px]">
        <div className="flex items-center gap-4 text-white/50">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-orange-500/60" />
            <span>Victoire {homeTeam}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-purple-500/60" />
            <span>Nul</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-blue-500/60" />
            <span>Victoire {awayTeam}</span>
          </div>
        </div>

        {hoveredCell ? (
          <div className="flex items-center gap-2 bg-black/60 px-3 py-1.5 rounded-xl border border-white/10 text-white font-mono">
            <span className="font-bold text-orange-400">Score {hoveredCell.h} - {hoveredCell.a} :</span>
            <span className="font-black text-white">{hoveredCell.prob.toFixed(2)}%</span>
            <span className="text-white/40">|</span>
            <span className="text-white/60">Cote : {hoveredCell.prob > 0 ? (100 / hoveredCell.prob).toFixed(2) : '999.00'}</span>
            <span className="text-white/40">|</span>
            <span className={hoveredCell.h + hoveredCell.a > 2.5 ? 'text-orange-400' : 'text-cyan-400'}>
              {hoveredCell.h + hoveredCell.a > 2.5 ? 'Over 2.5' : 'Under 2.5'}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1 text-white/40 italic">
            <Info className="w-3.5 h-3.5" />
            <span>Survolez une case pour inspecter les métriques détaillées.</span>
          </div>
        )}
      </div>
    </div>
  );
});
