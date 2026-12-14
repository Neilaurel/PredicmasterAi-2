import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { FileText, Search, ShieldAlert, Terminal, Download, Cpu, Activity, Clock } from 'lucide-react';
import { AnalysisLog } from '../types';
import { Card, CardContent } from './ui/Card';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

interface LogsViewProps {
  analysisLogs: AnalysisLog[];
}

export const LogsView: React.FC<LogsViewProps> = ({ analysisLogs }) => {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('all');

  // Compute telemetry metrics dynamically
  const telemetry = useMemo(() => {
    const totalSteps = analysisLogs.reduce((acc, log) => acc + log.steps.length, 0);
    const errorsCount = analysisLogs.reduce(
      (acc, log) => acc + log.steps.filter((s) => s.type === 'error').length,
      0
    );
    const aiReasoningsCount = analysisLogs.reduce(
      (acc, log) => acc + log.steps.filter((s) => s.type === 'ai_reasoning').length,
      0
    );
    return {
      totalSteps,
      errorsCount,
      aiReasoningsCount,
      engineStatus: 'Actif',
      apiLatency: '142ms'
    };
  }, [analysisLogs]);

  // Filter logs based on search query and category
  const filteredLogs = useMemo(() => {
    return analysisLogs
      .map((log) => {
        const matchesSearch = log.matchName.toLowerCase().includes(search.toLowerCase());
        const filteredSteps = log.steps.filter((step) => {
          if (filterType === 'all') return true;
          return step.type === filterType;
        });
        return { ...log, steps: filteredSteps, matchesSearch };
      })
      .filter((log) => log.matchesSearch && log.steps.length > 0);
  }, [analysisLogs, search, filterType]);

  // Export logs function
  const exportLogsAsText = () => {
    const textLines: string[] = [];
    textLines.push("=== SMARTPICK TERMINAL LOGS EXPORT ===");
    textLines.push(`Exported At: ${new Date().toLocaleString()}`);
    textLines.push("======================================\n");

    analysisLogs.forEach((log) => {
      textLines.push(`[SESSION ID: ${log.id}]`);
      textLines.push(`Match: ${log.matchName.toUpperCase()}`);
      textLines.push(`Date: ${log.timestamp ? new Date(log.timestamp).toLocaleString() : 'N/A'}`);
      textLines.push("Steps:");
      log.steps.forEach((step) => {
        textLines.push(`  [${step.time}] [${step.type.toUpperCase()}] ${step.action}`);
        if (step.details) {
          textLines.push(`    Details: ${step.details}`);
        }
      });
      textLines.push("\n--------------------------------------\n");
    });

    const blob = new Blob([textLines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smartpick_logs_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      key="logs"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-5xl mx-auto space-y-6"
      id="logs-view-container"
    >
      {/* Telemetry Dashboard Banner */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4" id="telemetry-grid">
        <Card className="p-4 bg-zinc-950/80 border-zinc-800">
          <div className="flex items-center space-x-3">
            <Cpu className="text-orange-500 w-5 h-5" />
            <div>
              <p className="text-[10px] text-zinc-500 uppercase font-black">Statut Engine</p>
              <p className="text-sm font-bold text-white">{telemetry.engineStatus}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4 bg-zinc-950/80 border-zinc-800">
          <div className="flex items-center space-x-3">
            <Clock className="text-blue-500 w-5 h-5" />
            <div>
              <p className="text-[10px] text-zinc-500 uppercase font-black">Latence API</p>
              <p className="text-sm font-bold text-white">{telemetry.apiLatency}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4 bg-zinc-950/80 border-zinc-800">
          <div className="flex items-center space-x-3">
            <Activity className="text-purple-500 w-5 h-5" />
            <div>
              <p className="text-[10px] text-zinc-500 uppercase font-black">Régulations IA</p>
              <p className="text-sm font-bold text-white">{telemetry.aiReasoningsCount}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4 bg-zinc-950/80 border-zinc-800">
          <div className="flex items-center space-x-3">
            <ShieldAlert className="text-red-500 w-5 h-5" />
            <div>
              <p className="text-[10px] text-zinc-500 uppercase font-black">Erreurs / Alertes</p>
              <p className="text-sm font-bold text-white">{telemetry.errorsCount}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-center bg-zinc-950/40 p-4 rounded-xl border border-zinc-800" id="filter-bar">
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Rechercher un match..."
            className="w-full bg-zinc-900 border border-zinc-800 text-sm text-white placeholder-zinc-500 pl-9 pr-4 py-2 rounded-lg focus:outline-none focus:border-orange-500"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-2 items-center w-full md:w-auto">
          {['all', 'decision', 'ai_reasoning', 'warning', 'error'].map((type) => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`text-xs px-3 py-1.5 rounded-lg font-bold uppercase transition-all ${
                filterType === type
                  ? 'bg-orange-500 text-white'
                  : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              {type === 'all'
                ? 'Tous'
                : type === 'decision'
                ? 'Décisions'
                : type === 'ai_reasoning'
                ? 'IA'
                : type === 'warning'
                ? 'Alerte'
                : 'Erreur'}
            </button>
          ))}

          {analysisLogs.length > 0 && (
            <Button variant="outlined" size="sm" onClick={exportLogsAsText} className="ml-auto md:ml-2">
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Exporter (.txt)
            </Button>
          )}
        </div>
      </div>

      {/* Terminal logs list */}
      {filteredLogs.length === 0 ? (
        <div
          className="text-center py-20 bg-zinc-950/20 rounded-2xl border border-dashed border-zinc-800"
          id="no-logs-fallback"
        >
          <FileText className="w-12 h-12 text-zinc-700 mx-auto mb-4" />
          <p className="text-zinc-500 font-bold uppercase text-xs tracking-widest">
            Aucun log ne correspond à vos filtres.
          </p>
          <p className="text-zinc-600 text-[10px] mt-2">
            Lancez une analyse pour alimenter la console ou modifiez vos filtres de recherche.
          </p>
        </div>
      ) : (
        <div className="space-y-6" id="logs-list">
          {filteredLogs.map((log) => (
            <div
              key={log.id}
              className="bg-black/40 border border-zinc-800 rounded-xl overflow-hidden shadow-lg"
              id={`log-card-${log.id}`}
            >
              <div className="bg-zinc-950/60 p-4 border-b border-zinc-800 flex justify-between items-center">
                <div className="flex items-center space-x-2">
                  <Terminal className="w-4 h-4 text-orange-500" />
                  <div>
                    <h3 className="font-bold text-sm uppercase tracking-wider text-orange-500">
                      {log.matchName}
                    </h3>
                    <p className="text-[9px] text-zinc-500 font-bold uppercase mt-0.5">
                      {log.timestamp
                        ? new Date(log.timestamp).toLocaleDateString('fr-FR', {
                            day: '2-digit',
                            month: 'long',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '--/--/----'}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <Badge variant="default" className="text-[9px] font-mono">
                    ID: {log.id.slice(0, 8)}...
                  </Badge>
                </div>
              </div>

              <div className="p-4 space-y-3 bg-zinc-950/10 font-mono">
                {log.steps.map((step, idx) => (
                  <div key={idx} className="flex gap-3 text-xs leading-relaxed">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-1.5 h-1.5 rounded-full mt-2 ${
                          step.type === 'error'
                            ? 'bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.6)]'
                            : step.type === 'warning'
                            ? 'bg-orange-500 shadow-[0_0_6px_rgba(249,115,22,0.6)]'
                            : step.type === 'decision'
                            ? 'bg-blue-500 shadow-[0_0_6px_rgba(59,130,246,0.6)]'
                            : step.type === 'ai_reasoning'
                            ? 'bg-purple-500 shadow-[0_0_6px_rgba(168,85,247,0.6)]'
                            : 'bg-zinc-500'
                        }`}
                      />
                      {idx < log.steps.length - 1 && <div className="w-px flex-1 bg-zinc-800 my-1" />}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[10px] text-zinc-600">{step.time}</span>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            step.type === 'error'
                              ? 'text-red-400'
                              : step.type === 'warning'
                              ? 'text-orange-400'
                              : step.type === 'decision'
                              ? 'text-blue-400'
                              : step.type === 'ai_reasoning'
                              ? 'text-purple-400'
                              : 'text-zinc-500'
                          }`}
                        >
                          {step.action}
                        </span>
                      </div>
                      {step.details && (
                        <div className="bg-zinc-950/80 rounded border border-zinc-900 p-2.5 mt-1">
                          <p className="text-[11px] text-zinc-400 font-medium leading-relaxed whitespace-pre-wrap">
                            {step.details}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
};
