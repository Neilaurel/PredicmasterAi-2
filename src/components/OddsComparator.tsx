import React from 'react';
import { motion } from 'motion/react';
import { Trophy, TrendingUp, ExternalLink } from 'lucide-react';

interface OddsComparatorProps {
  matchName?: string;
  bookmakerOdds?: {
    bookmaker: string;
    home: number;
    draw: number;
    away: number;
  }[];
}

export const OddsComparator: React.FC<OddsComparatorProps> = ({ matchName = "Match du Jour", bookmakerOdds }) => {
  const oddsList = Array.isArray(bookmakerOdds) ? bookmakerOdds.filter(o => o.home > 1 || o.draw > 1 || o.away > 1) : [];

  const bestHome = oddsList.length > 0 ? Math.max(...oddsList.map(o => o.home)) : 0;
  const bestDraw = oddsList.length > 0 ? Math.max(...oddsList.map(o => o.draw)) : 0;
  const bestAway = oddsList.length > 0 ? Math.max(...oddsList.map(o => o.away)) : 0;

  return (
    <div className="bg-[#16191E] border border-white/10 rounded-3xl p-6 shadow-xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xl font-black uppercase italic tracking-tight">Comparateur de <span className="text-orange-500">Cotes</span></h3>
          <p className="text-white/40 text-xs font-bold uppercase tracking-widest mt-1">{matchName} - Meilleures Cotes du Marché</p>
        </div>
        <div className="p-3 bg-orange-500/10 border border-orange-500/20 rounded-2xl text-orange-500">
          <Trophy className="w-5 h-5" />
        </div>
      </div>

      {oddsList.length === 0 ? (
        <div className="p-5 rounded-2xl bg-black/30 border border-white/10 text-xs font-mono text-white/50 text-center">
          Cotes bookmakers réelles non disponibles pour ce comparateur.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-white/40 text-[10px] font-black uppercase tracking-widest">
                <th className="pb-4">Bookmaker</th>
                <th className="pb-4 text-center">1 (Domicile)</th>
                <th className="pb-4 text-center">N (Nul)</th>
                <th className="pb-4 text-center">2 (Extérieur)</th>
                <th className="pb-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm font-bold">
              {oddsList.map((item, idx) => (
                <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-4 font-black uppercase tracking-wider">{item.bookmaker}</td>
                  <td className={`py-4 text-center font-mono ${item.home === bestHome ? 'text-orange-500 bg-orange-500/10 rounded-xl' : 'text-white'}`}>
                    {item.home.toFixed(2)} {item.home === bestHome && '🔥'}
                  </td>
                  <td className={`py-4 text-center font-mono ${item.draw === bestDraw ? 'text-orange-500 bg-orange-500/10 rounded-xl' : 'text-white'}`}>
                    {item.draw.toFixed(2)} {item.draw === bestDraw && '🔥'}
                  </td>
                  <td className={`py-4 text-center font-mono ${item.away === bestAway ? 'text-orange-500 bg-orange-500/10 rounded-xl' : 'text-white'}`}>
                    {item.away.toFixed(2)} {item.away === bestAway && '🔥'}
                  </td>
                  <td className="py-4 text-right">
                    <button className="px-4 py-2 bg-white/5 hover:bg-orange-500 border border-white/10 hover:border-orange-500 text-white hover:text-black rounded-xl text-[10px] font-black uppercase tracking-widest transition-all inline-flex items-center gap-1.5">
                      Parier <ExternalLink className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
