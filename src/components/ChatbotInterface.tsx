import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Bot,
  RotateCcw,
  ExternalLink,
  Loader2,
  Activity,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { auth } from '../firebase';

interface ChatbotInterfaceProps {
  embedded?: boolean;
}

interface LogEntry {
  time: string;
  action: string;
  details?: string;
  logType?: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  matchName?: string;
  status?: 'running' | 'completed' | 'error';
  error?: string;
  logs?: LogEntry[];
  sources?: { title: string; url: string }[];
}

export const ChatbotInterface: React.FC<ChatbotInterfaceProps> = ({ embedded = false }) => {
  const [selectedModel, setSelectedModel] = useState<string>('gemini-4-hydrogen');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Bonjour ! Assistant Quantitatif PredicmasterA (Gemini 4 Hydrogen · Google Search en temps réel).\nSaisissez une affiche parmi les 6 sports (Football, Hockey, Basket, Handball, Rugby, Tennis) pour lancer un audit strict Totaux Over/Under (Bi-Bases 10m + 6m Lieu, No-Vig, Kelly 1/4).'
    }
  ]);
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  // Listen to centralized analysis engine events
  useEffect(() => {
    const handleChatbotEvent = (e: any) => {
      const { type, matchName, action, logType, details, time, report, error } = e.detail || {};
      if (!matchName) return;

      if (type === 'start') {
        const msgId = `active-${matchName}-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          {
            id: `u-${Date.now()}`,
            role: 'user',
            content: `Analyse officielle lancée : ${matchName}`
          },
          {
            id: msgId,
            role: 'assistant',
            matchName,
            status: 'running',
            content: `Recherche Google en direct et extraction des 10 derniers matchs officiels consécutifs pour **${matchName}**...`,
            logs: [
              {
                time: new Date().toLocaleTimeString('fr-FR', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit'
                }),
                action: 'Initialisation de la collecte',
                details: 'Recherche en direct Google Search Grounding (Totals-Only)',
                logType: 'info'
              }
            ]
          }
        ]);
        setExpandedLogs((prev) => ({ ...prev, [msgId]: true }));
      } else if (type === 'log') {
        setMessages((prev) => {
          const index = [...prev].reverse().findIndex((m) => m.matchName === matchName && m.status === 'running');
          if (index === -1) return prev;
          const realIndex = prev.length - 1 - index;
          const target = prev[realIndex];
          const newLogs = [
            ...(target.logs || []),
            { time: time || new Date().toLocaleTimeString('fr-FR'), action, logType, details }
          ];
          const updated = [...prev];
          updated[realIndex] = { ...target, logs: newLogs };
          return updated;
        });
      } else if (type === 'complete') {
        const sources = (e.detail?.result?.sources || [])
          .map((s: any) => ({
            title: s.name || s.title || 'Source officielle',
            url: s.url
          }))
          .filter((s: any) => s.url);

        setMessages((prev) => {
          const index = [...prev].reverse().findIndex((m) => m.matchName === matchName);
          if (index === -1) {
            return [
              ...prev,
              {
                id: `rep-${Date.now()}`,
                role: 'assistant',
                matchName,
                status: 'completed',
                content: report || "Rapport d'analyse complété.",
                sources
              }
            ];
          }
          const realIndex = prev.length - 1 - index;
          const target = prev[realIndex];
          const updated = [...prev];
          updated[realIndex] = {
            ...target,
            status: 'completed',
            content: report || "Rapport d'analyse finalisé avec succès.",
            sources: sources.length > 0 ? sources : target.sources
          };
          return updated;
        });
      } else if (type === 'error') {
        setMessages((prev) => {
          const index = [...prev].reverse().findIndex((m) => m.matchName === matchName && m.status === 'running');
          if (index === -1) return prev;
          const realIndex = prev.length - 1 - index;
          const target = prev[realIndex];
          const updated = [...prev];
          updated[realIndex] = {
            ...target,
            status: 'error',
            error: error || 'Erreur inconnue',
            content: `Une erreur est survenue lors de l'analyse de **${matchName}** : ${error}`
          };
          return updated;
        });
      }
    };

    window.addEventListener('smartpick-chatbot-event', handleChatbotEvent);
    return () => window.removeEventListener('smartpick-chatbot-event', handleChatbotEvent);
  }, []);

  const handleLoadInDashboard = (matchName: string) => {
    window.dispatchEvent(new CustomEvent('smartpick-load-match', { detail: { matchName } }));
  };

  const handleClearHistory = () => {
    setMessages([
      {
        id: Date.now().toString(),
        role: 'assistant',
        content: 'Historique réinitialisé. Prêt pour une nouvelle analyse quantitative en temps réel.'
      }
    ]);
    setExpandedLogs({});
  };

  const handleSend = async (customQuery?: string) => {
    const query = (customQuery || input).trim();
    if (!query) return;

    const userMessage: Message = { id: 'u-' + Date.now(), role: 'user', content: query };
    setMessages((prev) => [...prev, userMessage]);
    if (!customQuery) setInput('');
    setIsLoading(true);

    try {
      let authHeader: Record<string, string> = {};
      if (auth.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          authHeader = { Authorization: `Bearer ${token}` };
        } catch (authErr) {
          console.warn('[Chatbot] Failed to retrieve auth token:', authErr);
        }
      }

      const payload: Record<string, any> = {
        message: query,
        history: [],
        model: selectedModel,
        useSearch: true,
        useUrlContext: /https?:\/\//i.test(query),
        noLiteFallback: selectedModel.startsWith('gemini-4'),
        usageTag: 'chat_assistant'
      };
      if (selectedModel.startsWith('gemini-4')) {
        payload.thinkingLevel = 'XHIGH';
      }

      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeader
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Erreur serveur (${response.status})`);
      }

      const reply = data.reply || data.error || 'Aucune donnée collectée.';
      const assistantMessage: Message = {
        id: 'a-' + Date.now(),
        role: 'assistant',
        content: reply,
        sources: data.sources || []
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error: any) {
      console.error('Chat error:', error);
      setMessages((prev) => [
        ...prev,
        {
          id: 'err-' + Date.now(),
          role: 'assistant',
          status: 'error',
          content: `Erreur : ${error.message || "Impossible de joindre l'assistant IA."}`
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!embedded) {
    return null;
  }

  return (
    <div className="w-full max-w-5xl mx-auto bg-[#12151B] border border-white/10 rounded-2xl flex flex-col h-[78vh] min-h-[600px] overflow-hidden shadow-2xl">
      {/* Header */}
      <div className="p-4 border-b border-white/10 flex flex-wrap justify-between items-center gap-3 bg-black/40">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400">
            <Bot size={18} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white tracking-wide uppercase">
              Assistant Quantitatif & Recherche Web
            </h2>
            <p className="text-[10px] font-mono text-white/40">
              Google Search Grounding · Bi-Bases 10m & 6m · Totaux Over/Under 6 Sports
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="bg-black/60 text-orange-400 border border-white/10 text-[11px] rounded-lg px-2.5 py-1.5 font-mono focus:outline-none focus:border-orange-500"
            title="Sélectionner le modèle IA"
          >
            <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Principal)</option>
            <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Économique)</option>
          </select>

          <button
            onClick={handleClearHistory}
            title="Réinitialiser le flux"
            className="text-white/50 hover:text-white px-3 py-1.5 rounded-lg hover:bg-white/5 transition-colors text-xs font-mono flex items-center gap-1.5 border border-white/10 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw size={14} />
            <span>Effacer</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs font-mono">
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} gap-2`}>
            <div
              className={`p-3.5 rounded-xl max-w-[95%] overflow-x-auto leading-relaxed ${
                m.role === 'user'
                  ? 'bg-orange-600 text-white font-medium whitespace-pre-wrap'
                  : 'bg-[#161A22] text-gray-200 border border-white/10 w-full'
              }`}
            >
              {m.role === 'user' ? (
                m.content
              ) : (
                <div className="space-y-3">
                  {/* Status Header when tracking an analysis */}
                  {m.matchName && (
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10 text-[11px]">
                      <div className="flex items-center gap-2 font-bold text-white">
                        {m.status === 'running' && <Loader2 size={14} className="animate-spin text-orange-400" />}
                        {m.status === 'completed' && <CheckCircle2 size={14} className="text-emerald-400" />}
                        {m.status === 'error' && <AlertCircle size={14} className="text-rose-400" />}
                        <span>{m.matchName}</span>
                      </div>
                      {m.logs && m.logs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedLogs((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                          className="text-white/50 hover:text-white flex items-center gap-1 text-[10px] cursor-pointer"
                        >
                          <span>Journal ({m.logs.length})</span>
                          {expandedLogs[m.id] ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Expandable logs */}
                  {m.logs && m.logs.length > 0 && expandedLogs[m.id] && (
                    <div className="bg-black/40 border border-white/5 rounded-lg p-2.5 space-y-1.5 text-[10px] text-white/60">
                      {m.logs.map((l, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <span className="text-white/30 shrink-0 tabular-nums">{l.time}</span>
                          <span className="text-orange-400 font-bold shrink-0">{l.action}</span>
                          {l.details && <span className="text-white/60">{l.details}</span>}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Markdown Body */}
                  <div className="prose prose-invert prose-xs max-w-none space-y-2">
                    <ReactMarkdown
                      components={{
                        a: ({ node, ...props }) => (
                          <a
                            {...props}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-orange-400 hover:text-orange-300 underline font-semibold inline-flex items-center gap-1"
                          >
                            {props.children}
                            <ExternalLink size={11} className="inline shrink-0" />
                          </a>
                        ),
                        table: ({ node, ...props }) => (
                          <div className="overflow-x-auto my-2 border border-white/10 rounded-lg">
                            <table {...props} className="min-w-full divide-y divide-white/10 text-[11px] tabular-nums" />
                          </div>
                        ),
                        th: ({ node, ...props }) => (
                          <th
                            {...props}
                            className="bg-black/50 px-2.5 py-1.5 text-left text-orange-400 font-semibold border-b border-white/10"
                          />
                        ),
                        td: ({ node, ...props }) => (
                          <td {...props} className="px-2.5 py-1.5 border-b border-white/5" />
                        )
                      }}
                    >
                      {m.content}
                    </ReactMarkdown>
                  </div>

                  {/* Google Search Grounding Sources */}
                  {m.sources && m.sources.length > 0 && (
                    <div className="pt-2.5 border-t border-white/10 text-[11px]">
                      <span className="text-white/50 font-semibold block mb-1.5">
                        Sources vérifiées Google Search ({m.sources.length}) :
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {m.sources.map((src, i) => (
                          <a
                            key={i}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-black/50 hover:bg-white/10 border border-white/10 hover:border-orange-500/40 text-orange-400 hover:text-orange-300 px-2 py-1 rounded text-[10px] inline-flex items-center gap-1 transition-colors"
                          >
                            <span>{src.title}</span>
                            <ExternalLink size={10} className="shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {m.matchName && m.status === 'completed' && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => handleLoadInDashboard(m.matchName!)}
                        className="inline-flex items-center gap-1.5 bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 hover:text-orange-300 px-3 py-1.5 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer border border-orange-500/30"
                      >
                        <Activity size={12} />
                        <span>Ouvrir dans le dashboard</span>
                        <ExternalLink size={11} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2.5 text-orange-400 text-xs italic bg-white/5 p-3 rounded-lg border border-white/10 w-fit">
            <Loader2 size={16} className="animate-spin text-orange-400" />
            <span>{selectedModel} & Google Search collectent les données officielles en direct...</span>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <div className="p-3.5 border-t border-white/10 bg-black/50 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isLoading) {
              handleSend();
            }
          }}
          disabled={isLoading}
          className="flex-1 bg-black/60 text-white rounded-xl px-4 py-3 text-xs font-mono focus:outline-none focus:border-orange-500/60 border border-white/10 placeholder:text-white/30 disabled:opacity-50"
          placeholder="Saisissez une affiche + cotes Over/Under optionnelles (ex: Arsenal vs Chelsea, Over 2.5=1.92 Under 2.5=1.90)..."
        />
        <button
          onClick={() => handleSend()}
          disabled={isLoading || !input.trim()}
          className="bg-orange-500 hover:bg-orange-400 text-black px-5 py-3 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center font-black uppercase text-xs tracking-wider gap-2 cursor-pointer shrink-0 whitespace-nowrap"
        >
          {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          <span className="hidden sm:inline">Envoyer</span>
        </button>
      </div>
    </div>
  );
};
