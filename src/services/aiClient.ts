import { auth } from '../firebase';
import { AiRequest, AiResponse } from '../types';

export const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

let activeSessionModel = 'gemini-4-hydrogen';

export const getActiveSessionModel = () => activeSessionModel;
export const setActiveSessionModel = (model: string) => {
  activeSessionModel = model;
};

export const safeJsonParse = (text: any): any => {
  if (!text || typeof text !== 'string') return {};
  try {
    return JSON.parse(text);
  } catch {
    // Nettoyage des balises markdown éventuelles
    try {
      const cleaned = text.replace(/```json|```/g, "").trim();
      return JSON.parse(cleaned);
    } catch {
      // Détection de bloc d'accolades ou de crochets
      try {
        const match = text.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
        if (match) {
          return JSON.parse(match[0]);
        }
      } catch {
        // Fallback
      }
      return {};
    }
  }
};

export const callAiWithRetry = async (
  request: AiRequest,
  maxRetries = 3,
  initialDelay = 2500
): Promise<AiResponse> => {
  let lastError: any;
  const currentModel = activeSessionModel;
  const fallbackModel = 'gemini-3.5-flash-lite';

  let authHeader: Record<string, string> = {};
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      authHeader = { Authorization: `Bearer ${token}` };
    } catch (e) {
      console.warn("Could not retrieve auth token for AI proxy:", e);
    }
  }

  for (let i = 0; i < maxRetries; i++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 180000); // 180s timeout for XHIGH / Search Grounding

    try {
      const rawConfig: any = { ...(request.config || {}) };
      const noLiteFallback = Boolean(
        rawConfig.tools?.length ||
          rawConfig.responseSchema ||
          rawConfig.thinkingConfig?.thinkingLevel === 'XHIGH' ||
          rawConfig.thinkingConfig?.thinkingLevel === 'HIGH'
      );

      const modelToUse = i > 0 && !noLiteFallback ? fallbackModel : currentModel;
      const finalRequest = { ...request, model: modelToUse };
      const cleanedConfig: any = { ...(finalRequest.config || {}) };
      if (modelToUse.startsWith('gemini-4')) {
        delete cleanedConfig.temperature;
        delete cleanedConfig.topP;
        delete cleanedConfig.topK;
        delete cleanedConfig.candidateCount;
        if (cleanedConfig.thinkingConfig) {
          const { thinkingBudget: _removed, ...restThinking } = cleanedConfig.thinkingConfig;
          cleanedConfig.thinkingConfig = Object.keys(restThinking).length > 0 ? restThinking : undefined;
          if (!cleanedConfig.thinkingConfig) delete cleanedConfig.thinkingConfig;
        }
      }

      let res: Response;
      try {
        res = await fetch('/api/gemini/generate', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            ...authHeader
          },
          body: JSON.stringify({
            model: modelToUse,
            contents: finalRequest.contents,
            config: cleanedConfig,
            forceRefresh: finalRequest.forceRefresh || cleanedConfig?.forceRefresh,
            noLiteFallback,
            usageTag: finalRequest.usageTag || 'autre'
          })
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const responseText = await res.text();
      let data: any;
      try {
        data = JSON.parse(responseText);
      } catch (parseErr) {
        throw new Error(`Réponse invalide du serveur (${res.status}): ${responseText.substring(0, 100)}`);
      }

      if (!res.ok) {
        const errMsg = data.details 
          ? `${data.error || 'Error'}: ${data.details}` 
          : (data.error || `Proxy Gemini request failed (${res.status})`);
        throw new Error(errMsg);
      }

      const text = data.text;
      return { text, response: data };
    } catch (err: any) {
      let finalErr = err;
      if (err.name === 'AbortError') {
        finalErr = new Error("Dépassement du temps de réponse de l'API Gemini (Timeout de 180s).");
        console.warn("[TIMEOUT] Requête expirée après 180 secondes.");
      }

      lastError = finalErr;
      const errorMsg = finalErr?.message?.toLowerCase() || '';
      const isRateLimit = errorMsg.includes('quota') || errorMsg.includes('429') || errorMsg.includes('exhausted') || errorMsg.includes('limit');
      const isInternalError = errorMsg.includes('internal') || errorMsg.includes('500') || errorMsg.includes('503') || errorMsg.includes('deadlock') || errorMsg.includes('demand') || errorMsg.includes('unavail') || errorMsg.includes('temporar') || errorMsg.includes('erreur lors de la génération') || errorMsg.includes('timeout');

      if ((isRateLimit || isInternalError) && i < maxRetries - 1) {
        const delay = isRateLimit 
          ? initialDelay * Math.pow(2.5, i) 
          : initialDelay * Math.pow(1.8, i);
        console.warn(`Appel API IA échoué via proxy, tentative ${i + 1}/${maxRetries} dans ${Math.round(delay)}ms...`);
        await sleep(delay);
        continue;
      }
      throw finalErr;
    }
  }
  throw lastError;
};
