import React, { useState, useEffect } from 'react';
import { AlertCircle, Clock, Key, X } from 'lucide-react';
import { motion } from 'motion/react';

export interface ParsedGeminiError {
  isQuotaExceeded: boolean;
  model?: string;
  limit?: string;
  retryAfterSeconds?: number;
  originalMessage: string;
}

export const parseGeminiError = (errStr: string | null): ParsedGeminiError | null => {
  if (!errStr) return null;
  
  const lower = errStr.toLowerCase();
  const isQuota = lower.includes('quota') || 
                  lower.includes('429') || 
                  lower.includes('exhausted') || 
                  lower.includes('rate limit') || 
                  lower.includes('rate_limit') ||
                  lower.includes('too many requests');
  
  if (!isQuota) return { isQuotaExceeded: false, originalMessage: errStr };

  try {
    const jsonMatch = errStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const errorObj = parsed.error || parsed;
      const message = errorObj.message || "";
      
      let retrySecs = 0;
      if (errorObj.details) {
        const retryInfo = errorObj.details.find((d: any) => d['@type']?.includes('RetryInfo') || d.retryDelay);
        if (retryInfo && retryInfo.retryDelay) {
          retrySecs = parseInt(retryInfo.retryDelay) || 0;
        }
      }
      
      if (!retrySecs) {
        const secondsMatch = message.match(/Please retry in (\d+(\.\d+)?)/i);
        if (secondsMatch) {
          retrySecs = Math.ceil(parseFloat(secondsMatch[1]));
        }
      }

      let model = "gemini-4-hydrogen";
      let limit = "20";
      if (errorObj.details) {
        const quotaFailure = errorObj.details.find((d: any) => d['@type']?.includes('QuotaFailure') || d.violations);
        if (quotaFailure && quotaFailure.violations) {
          const violation = quotaFailure.violations[0];
          if (violation) {
            if (violation.quotaDimensions?.model) model = violation.quotaDimensions.model;
            if (violation.quotaValue) limit = violation.quotaValue;
          }
        }
      }

      return {
        isQuotaExceeded: true,
        model,
        limit,
        retryAfterSeconds: retrySecs > 0 ? retrySecs : undefined,
        originalMessage: message || errorObj.message || errStr
      };
    }
  } catch {
    // Parsing failed, fallback to regex search in the plain string
  }

  let retryAfterSeconds: number | undefined;
  const secondsMatch = errStr.match(/retry in (\d+(\.\d+)?)/i);
  if (secondsMatch) {
    retryAfterSeconds = Math.ceil(parseFloat(secondsMatch[1]));
  } else {
    const secondsMatch2 = errStr.match(/(\d+)\s*s/i);
    if (secondsMatch2) {
      retryAfterSeconds = parseInt(secondsMatch2[1]);
    }
  }

  return {
    isQuotaExceeded: true,
    retryAfterSeconds,
    originalMessage: errStr
  };
};

export interface GeminiErrorCardProps {
  error: string;
  onClear?: () => void;
  onRetry?: () => void;
}

export function GeminiErrorCard({ error, onClear, onRetry }: GeminiErrorCardProps) {
  const parsed = parseGeminiError(error);
  const [timeLeft, setTimeLeft] = useState<number | null>(parsed?.retryAfterSeconds || null);

  useEffect(() => {
    if (timeLeft === null) return;
    if (timeLeft <= 0) {
      setTimeLeft(null);
      return;
    }
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft]);

  if (!parsed) return null;

  if (parsed.isQuotaExceeded) {
    return (
      <motion.div 
        initial={{ opacity: 0, y: -10 }} 
        animate={{ opacity: 1, y: 0 }} 
        className="max-w-2xl mx-auto mb-8 bg-orange-500/10 border border-orange-500/20 p-6 rounded-3xl relative overflow-hidden text-orange-400 shadow-xl"
      >
        <button 
          onClick={onClear} 
          className="absolute top-4 right-4 text-white/40 hover:text-white transition-colors"
          title="Fermer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-4 relative z-10">
          <div className="p-3 bg-orange-500/20 rounded-2xl text-orange-500 mt-1">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <h4 className="text-base font-black uppercase tracking-wider text-white">
                Quota Limite Atteint (API Gemini)
              </h4>
              <p className="text-xs text-white/60 mt-1 leading-relaxed">
                Le quota de requêtes pour le modèle <code className="bg-white/10 px-1 py-0.5 rounded text-orange-300 text-[11px] font-mono">{parsed.model || 'gemini-4-hydrogen'}</code> a été temporairement dépassé.
              </p>
            </div>

            {timeLeft !== null && (
              <div className="flex items-center gap-2 bg-orange-500/20 px-4 py-2 rounded-xl border border-orange-500/30 text-xs text-orange-300 font-bold w-fit">
                <Clock className="w-4 h-4" />
                <span>Veuillez patienter : {timeLeft} secondes avant de réessayer</span>
              </div>
            )}

            <div className="pt-2 border-t border-white/5 space-y-2">
              <p className="text-[11px] text-white/50 leading-relaxed font-medium">
                La limite de requêtes par minute (RPM) de votre compte ou de la clé API a été atteinte. Le système bascule automatiquement sur les modèles secondaires ou patiente selon le délai recommandé.
              </p>
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0, y: -10 }} 
      animate={{ opacity: 1, y: 0 }} 
      className="max-w-2xl mx-auto mb-8 bg-red-500/10 border border-red-500/20 p-5 rounded-3xl relative overflow-hidden text-red-400 shadow-xl"
    >
      <button 
        onClick={onClear} 
        className="absolute top-4 right-4 text-white/40 hover:text-white transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
      <div className="flex items-start gap-3 relative z-10">
        <div className="p-2.5 bg-red-500/20 rounded-2xl text-red-500 mt-0.5">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <h4 className="text-sm font-black uppercase tracking-wider text-white">Une erreur est survenue</h4>
          <p className="text-xs text-white/70 mt-1 leading-relaxed font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">
            {parsed.originalMessage}
          </p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="mt-3 px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all"
            >
              Réessayer l'analyse
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
