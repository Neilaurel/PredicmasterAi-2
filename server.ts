import dotenv from "dotenv";
dotenv.config();
dotenv.config({ path: ".env.local", override: true });
import express from "express";
import path from "path";
import { google } from "googleapis";
import { requireAuth, AuthRequest } from "./src/middleware/auth.ts";
import { errorHandler } from "./src/middleware/errorHandler.ts";
import { db, isSqlConfigured } from "./src/db/index.ts";
import { history, bets, bankroll, analysisLogs } from "./src/db/schema.ts";
import { historySchema, betSchema, bankrollSchema } from "./src/utils/schemas.ts";
import { eq, desc, and } from "drizzle-orm";
import { GoogleGenAI } from "@google/genai";
import zlib from "zlib";
import fs from "fs";
import crypto from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  getSportsApisStatus,
  FootballDataOrgClient,
  ApiFootballClient,
  TheOddsApiClient,
  scrapeHtmlTables,
  aggregateSportsData,
  getUpcomingFixtures,
  UpcomingFixtureData,
  safeFetchPublicUrl,
  sanitizeErrorMessage
} from "./src/services/sportsApis.ts";
import {
  createCheerioMcpServer,
  CHEERIO_MCP_TOOL_CATALOG,
  runCheerioMcpTool,
  enrichPromptWithCheerioUrls
} from "./src/services/cheerioMcp.ts";
import { MASTER_PROMPT_TOTALS_ENGINE } from "./src/constants.ts";
import { SlidingWindowRateLimiter, GeminiQuotaTracker } from "./src/utils/quotaAndRateLimit.ts";
import { EspnPublicClient } from "./src/services/espnClient.ts";
import { z } from "zod";

// Structured Server-side Logger for telemetry and diagnostics
export class ServerLogger {
  static log(level: "INFO" | "WARN" | "ERROR" | "DEBUG", category: string, message: string, meta?: any) {
    const timestamp = new Date().toISOString();
    const logObject = {
      timestamp,
      level,
      category,
      message,
      ...(meta ? { metadata: meta } : {})
    };

    if (process.env.NODE_ENV === "production") {
      // In production, emit raw structured JSON logs for modern cloud log routers (Datadog, Cloud Logging, Sentry)
      console.log(JSON.stringify(logObject));
    } else {
      // In development, emit beautifully styled color-coded terminal logs for instant scanning
      const colors = {
        INFO: "\x1b[32m",    // green
        WARN: "\x1b[33m",    // yellow
        ERROR: "\x1b[31m",   // red
        DEBUG: "\x1b[36m",   // cyan
        RESET: "\x1b[0m"
      };
      const color = colors[level] || colors.RESET;
      console.log(`[${timestamp}] ${color}${level}${colors.RESET} [\x1b[35m${category}\x1b[0m] ${message}`, meta ? JSON.stringify(meta) : '');
    }
  }

  static info(category: string, message: string, meta?: any) {
    this.log("INFO", category, message, meta);
  }

  static warn(category: string, message: string, meta?: any) {
    this.log("WARN", category, message, meta);
  }

  static error(category: string, message: string, meta?: any) {
    this.log("ERROR", category, message, meta);
  }

  static debug(category: string, message: string, meta?: any) {
    this.log("DEBUG", category, message, meta);
  }
}

// Request telemetry logging middleware (focused on API endpoints)
const requestTelemetryMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  // Only monitor API endpoints to avoid logging noisy Vite static asset module transforms
  if (!req.path.startsWith("/api")) {
    return next();
  }

  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    const category = "API_TELEMETRY";
    const logData = {
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      durationMs: duration,
      ip: req.ip || req.headers["x-forwarded-for"]
    };

    if (res.statusCode >= 500) {
      ServerLogger.error(category, `Request Failed: ${req.method} ${req.originalUrl}`, logData);
    } else if (res.statusCode >= 400) {
      ServerLogger.warn(category, `Request Warning: ${req.method} ${req.originalUrl}`, logData);
    } else {
      ServerLogger.info(category, `Request Succeeded: ${req.method} ${req.originalUrl}`, logData);
    }
  });
  next();
};

const PORT = 3000;

// Compression/decompression helpers for high-density database storage
function compressPayload(jsonStr: string): string {
  try {
    const buffer = zlib.gzipSync(Buffer.from(jsonStr, "utf-8"));
    return buffer.toString("base64");
  } catch (err) {
    console.error("[Payload Compression Error]", err);
    return jsonStr;
  }
}

function decompressPayload(compressedBase64: string): string {
  try {
    if (compressedBase64.startsWith("H4sI") || compressedBase64.startsWith("eJy")) {
      const buffer = Buffer.from(compressedBase64, "base64");
      return zlib.gunzipSync(buffer).toString("utf-8");
    }
    return compressedBase64;
  } catch (err) {
    console.error("[Payload Decompression Error]", err);
    return compressedBase64;
  }
}

// Dynamic GoogleGenAI client manager to support runtime key updates
let lastApiKey: string | null = null;
let aiClient: GoogleGenAI | null = null;

function getAiClient() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY holds no value. Please configure it in Settings.");
  }
  if (!aiClient || lastApiKey !== key) {
    const suffix = key.length > 4 ? `...${key.substring(key.length - 4)}` : '';
    console.info(`[SERVER] Initializing new GoogleGenAI client with key: ${suffix}`);
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
    lastApiKey = key;
  }
  return aiClient;
}

// Helper to get authorized sheets client (never falls back to global token for unauthenticated callers)
const getSheetsClient = (req?: AuthRequest, allowServerTokenFallback = false) => {
  let token = req?.headers?.authorization;
  if (token && token.startsWith('Bearer ')) {
    token = token.substring(7);
  }
  // Ignore Firebase ID tokens (which are JSON Web Tokens starting with "eyJ" and containing exactly 3 dot-separated parts)
  const isFirebaseIdToken = token && token.startsWith('eyJ') && token.split('.').length === 3;
  if (isFirebaseIdToken) {
    token = undefined;
  }
  if (!token && allowServerTokenFallback && req?.user?.uid) {
    token = process.env.GOOGLE_OAUTH_ACCESS_TOKEN;
  }
  if (!token) {
    throw new Error("Jeton Google OAuth manquant. Veuillez vous connecter avec Google Sheets.");
  }
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: token });
  return google.sheets({ version: "v4", auth });
};

function setBoundedCache<T>(cache: Map<string, T>, key: string, value: T, maxEntries: number) {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, value);
}

function timingSafeSecretMatch(submitted: string, configured: string): boolean {
  if (!submitted || !configured) return false;
  const hashA = crypto.createHash("sha256").update(submitted).digest();
  const hashB = crypto.createHash("sha256").update(configured).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function escapeXmlOrAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function createApp() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });
  app.use(requestTelemetryMiddleware);
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ limit: "2mb", extended: true }));

  // Helper to normalize cache keys (lowercase, stripped of diacritics and excessive whitespace)
  const normalizeCacheKey = (raw: string): string => {
    return raw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  // In-memory cache for Google Search Grounding & JSON extraction requests (short TTL for live sports data)
  const searchCache = new Map<string, { text: string; timestamp: number; groundingMetadata?: any; sources?: any[] }>();
  const CACHE_TTL = 20 * 60 * 1000; // 20 minutes for fresh web scores, injuries, and odds
  const JSON_CACHE_TTL = 60 * 60 * 1000; // 60 minutes for deterministic JSON structuring

  // In-memory model cooldown tracking map (modelName -> expiry timestamp ms)
  const modelCooldowns = new Map<string, number>();

  function extractRetryDelayMs(errMsg: string): number {
    const secondsMatch = errMsg.match(/retry in (\d+(\.\d+)?)/i) || errMsg.match(/(\d+)\s*s/i);
    if (secondsMatch) {
      const secs = parseFloat(secondsMatch[1]);
      if (!isNaN(secs) && secs > 0) {
        return Math.ceil(secs * 1000) + 2000; // Add 2s buffer
      }
    }
    return 45000; // Default 45s cooldown for 429 quota exhaustion
  }

  // Dynamic model locking to lock onto the successful fallback model in case of quota / demand errors
  let activeModelOverride: string | null = null;

  // Real-time Gemini Quota & Token Tracker + Sliding-Window Rate Limiters
  const quotaTracker = new GeminiQuotaTracker();
  const geminiRateLimiter = new SlidingWindowRateLimiter();
  const sportsRateLimiter = new SlidingWindowRateLimiter();
  const scrapeRateLimiter = new SlidingWindowRateLimiter();

  const getRateLimitClientKey = (req: AuthRequest, scope: string): string => {
    const uid = req.user?.uid;
    const forwarded = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim();
    const ip = uid || forwarded || req.ip || "local";
    return `${scope}:${ip}`;
  };

  const rateLimitMiddleware = (
    limiter: SlidingWindowRateLimiter,
    scope: string,
    maxRequests: number,
    windowMs: number
  ) => (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    const decision = limiter.check(getRateLimitClientKey(req, scope), maxRequests, windowMs);
    res.setHeader("X-RateLimit-Limit", String(decision.limit));
    res.setHeader("X-RateLimit-Remaining", String(decision.remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(decision.resetAt / 1000)));
    if (!decision.allowed) {
      res.setHeader("Retry-After", String(decision.retryAfterSeconds));
      return res.status(429).json({
        error: `Limite de requêtes atteinte (${scope}). Réessayez dans ${decision.retryAfterSeconds}s.`,
        retryAfterSeconds: decision.retryAfterSeconds,
        retryable: true
      });
    }
    return next();
  };

  const quotaLimiter = new SlidingWindowRateLimiter();
  const authExportLimiter = new SlidingWindowRateLimiter();

  const aiRateLimit = rateLimitMiddleware(geminiRateLimiter, "gemini", 35, 60_000);
  const sportsRateLimit = rateLimitMiddleware(sportsRateLimiter, "sports", 60, 60_000);
  const scrapeRateLimit = rateLimitMiddleware(scrapeRateLimiter, "scrape", 30, 60_000);
  const quotaRateLimit = rateLimitMiddleware(quotaLimiter, "quota", 20, 15 * 60_000);
  const exportAuthRateLimit = rateLimitMiddleware(authExportLimiter, "export_auth", 10, 15 * 60_000);

  // Quota & Usage Telemetry Endpoints
  app.get("/api/gemini/quota", (_req, res) => {
    res.json(quotaTracker.getSnapshot(modelCooldowns, activeModelOverride, searchCache.size));
  });

  app.post("/api/gemini/quota/limits", requireAuth, quotaRateLimit, (req, res) => {
    const schema = z.object({
      model: z.enum(["gemini-4-hydrogen", "gemini-3.5-flash-lite"]),
      dailyLimit: z.number().int().min(1).max(2000).optional(),
      rpmLimit: z.number().int().min(1).max(200).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Paramètres de quota invalides." });
    }
    quotaTracker.updateLimits(parsed.data.model, parsed.data.dailyLimit, parsed.data.rpmLimit);
    return res.json(quotaTracker.getSnapshot(modelCooldowns, activeModelOverride, searchCache.size));
  });

  app.post("/api/gemini/quota/reset", requireAuth, quotaRateLimit, (req, res) => {
    const schema = z.object({
      clearCooldowns: z.boolean().optional(),
      clearCache: z.boolean().optional()
    }).optional();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Paramètres de réinitialisation invalides." });
    }
    quotaTracker.resetToday();
    if (parsed.data?.clearCooldowns) {
      modelCooldowns.clear();
      activeModelOverride = null;
    }
    if (parsed.data?.clearCache) {
      searchCache.clear();
    }
    return res.json(quotaTracker.getSnapshot(modelCooldowns, activeModelOverride, searchCache.size));
  });

  // Server-side Source Export Authorization (Firebase Auth OR process.env.EXPORT_PASSCODE; constant-time check + rate limit)
  app.post("/api/admin/export-verify", exportAuthRateLimit, requireAuth, (req: AuthRequest, res) => {
    if (req.user?.uid) {
      return res.json({ authorized: true, method: "firebase_auth", uid: req.user.uid });
    }
    const configuredPasscode = (process.env.EXPORT_PASSCODE || "").trim();
    const submittedPasscode = typeof req.body?.passcode === "string" ? req.body.passcode.trim() : "";
    if (configuredPasscode && submittedPasscode && timingSafeSecretMatch(submittedPasscode, configuredPasscode)) {
      return res.json({ authorized: true, method: "server_passcode" });
    }
    return res.status(401).json({
      authorized: false,
      error: configuredPasscode
        ? "Connectez-vous avec Google ou saisissez le code serveur configuré (EXPORT_PASSCODE)."
        : "Connectez-vous avec votre compte Google pour autoriser l'exportation sécurisée."
    });
  });

  // Secure Server-Side Gemini API Proxy with parameter locking, caching, and model optimization
  app.post("/api/gemini/generate", requireAuth, aiRateLimit, async (req, res) => {
      const { model, contents, config, forceRefresh, noLiteFallback, usageTag } = req.body;
      const categoryTag = typeof usageTag === "string" && usageTag.trim() ? usageTag.trim() : "autre";

    if (!contents) {
      return res.status(400).json({ error: "contents are required" });
    }

    try {
      const contentsStr = typeof contents === 'string' ? contents : JSON.stringify(contents);
      const finalConfig = { ...(config || {}) };
      const isForceRefresh = Boolean(forceRefresh || finalConfig.forceRefresh || req.headers['x-force-refresh'] === 'true');
      // Normalize tools format (support both Models API { googleSearch: {} } and Interactions API { type: "google_search" })
      if (finalConfig.tools && Array.isArray(finalConfig.tools)) {
        finalConfig.tools = finalConfig.tools.map((t: any) => {
          if (t && t.type === 'google_search') {
            return { googleSearch: {} };
          }
          return t;
        });
      }

      const hasGoogleSearch = finalConfig.tools && finalConfig.tools.some((t: any) => t.googleSearch || t.type === 'google_search');
      
      const isJsonExtraction = finalConfig.responseMimeType === "application/json" || 
                               contentsStr.toLowerCase().includes("json strict") || 
                               contentsStr.toLowerCase().includes("format de sortie (json strict)") ||
                               contentsStr.toLowerCase().includes("structured");

      // 1. Normalized caching check for Grounding Search and structured extraction queries
      const shouldCache = hasGoogleSearch || isJsonExtraction;
      const effectiveTtl = hasGoogleSearch ? CACHE_TTL : JSON_CACHE_TTL;
      const normalizedKey = `${model || 'default'}_${hasGoogleSearch ? 'search' : 'raw'}_${normalizeCacheKey(contentsStr)}`;
      
      if (isForceRefresh) {
        activeModelOverride = null;
        modelCooldowns.clear();
        searchCache.delete(normalizedKey);
        console.info(`[GEMINI PROXY] Force refresh requested - purged cache and reset model lock & cooldowns.`);
      } else if (shouldCache) {
        const cached = searchCache.get(normalizedKey);
        if (cached && (Date.now() - cached.timestamp < effectiveTtl)) {
          quotaTracker.recordCacheHit(model || 'gemini-4-hydrogen', categoryTag);
          console.info(`[GEMINI PROXY] Cache HIT: Serving normalized from memory (${normalizedKey.substring(0, 60)}...)`);
          return res.json({ text: cached.text, cached: true, groundingMetadata: cached.groundingMetadata || null });
        }
      }

      const ai = getAiClient();
      const preventLiteFallback = Boolean(noLiteFallback || hasGoogleSearch || finalConfig.responseSchema);
      
      // Base model priority using supported SKILL.md models
      const BASE_MODELS = preventLiteFallback
        ? ['gemini-4-hydrogen']
        : ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
      
      // Clean up expired cooldowns
      const now = Date.now();
      for (const [m, expiry] of modelCooldowns.entries()) {
        if (expiry <= now) {
          modelCooldowns.delete(m);
        }
      }

      // Filter out models currently in active cooldown
      let availableModels = BASE_MODELS.filter(m => !modelCooldowns.has(m));
      if (availableModels.length === 0) {
        availableModels = [...BASE_MODELS];
      }

      let candidateModels: string[] = [...availableModels];
      
      if (activeModelOverride && !modelCooldowns.has(activeModelOverride) && BASE_MODELS.includes(activeModelOverride)) {
        candidateModels = [activeModelOverride, ...candidateModels.filter(m => m !== activeModelOverride)];
        console.info(`[GEMINI PROXY] Prioritizing dynamically locked model: ${activeModelOverride}`);
      }

      // Strict policy: allow active Gemini models from SKILL.md; reject legacy & paid tiers
      const isAllowedModel = (m: string) => {
        if (!m || typeof m !== 'string') return false;
        if (m.includes('1.0') || m.includes('1.5') || m.includes('2.0') || m.includes('3.0')) return false;
        if (m.includes('neon') || m.includes('carbon') || m.includes('argon') || m.includes('pro') || m.includes('ultra')) return false;
        return m === 'gemini-4-hydrogen' || m === 'gemini-3.5-flash-lite';
      };

      if (model && !isAllowedModel(model)) {
        console.warn(`[GEMINI PROXY] Model ${model} is not allowed. Redirecting to gemini-4-hydrogen.`);
      }

      if (model && isAllowedModel(model)) {
        if (!candidateModels.includes(model)) {
          if (!modelCooldowns.has(model)) {
            candidateModels.unshift(model);
          } else {
            candidateModels.push(model);
          }
        } else {
          candidateModels = [model, ...candidateModels.filter(m => m !== model)];
        }
      }

      // Temperature setting for legacy 2.5/3.x models only (stripped automatically for gemini-4-*)
      const requestedTemp = finalConfig.temperature !== undefined ? Number(finalConfig.temperature) : 0;
      finalConfig.temperature = isNaN(requestedTemp) ? 0 : requestedTemp;

      let response;
      let lastErr;
      let modelUsed = 'gemini-4-hydrogen';
      
      // Loop through the candidate models with brief retry for transient errors
      for (let i = 0; i < candidateModels.length; i++) {
        const currentModel = candidateModels[i];
        
        // Prepare model-specific config (deep-clone thinkingConfig per attempt)
        const modelConfig: any = {
          ...finalConfig,
          ...(finalConfig.thinkingConfig ? { thinkingConfig: { ...finalConfig.thinkingConfig } } : {})
        };

        // CRITICAL: gemini-4-* deprecates temperature, topP, topK, candidateCount, thinkingBudget, and MINIMAL thinkingLevel
        if (currentModel.startsWith('gemini-4')) {
          delete modelConfig.temperature;
          delete modelConfig.topP;
          delete modelConfig.topK;
          delete modelConfig.candidateCount;
          if (modelConfig.thinkingConfig) {
            delete modelConfig.thinkingConfig.thinkingBudget;
            if (modelConfig.thinkingConfig.thinkingLevel === 'MINIMAL') {
              modelConfig.thinkingConfig.thinkingLevel = 'LOW';
            }
            if (Object.keys(modelConfig.thinkingConfig).length === 0) {
              delete modelConfig.thinkingConfig;
            }
          }
        } else if (currentModel.startsWith('gemini-3') && modelConfig.thinkingConfig?.thinkingLevel === 'XHIGH') {
          modelConfig.thinkingConfig.thinkingLevel = 'HIGH';
        } else if (currentModel.startsWith('gemini-2.5') && modelConfig.thinkingConfig) {
          // thinkingLevel is only valid on Gemini 3 and Gemini 4 models
          delete modelConfig.thinkingConfig.thinkingLevel;
          if (Object.keys(modelConfig.thinkingConfig).length === 0) {
            delete modelConfig.thinkingConfig;
          }
        }

        // CRITICAL: Gemini API does not support responseMimeType or responseSchema when tools are present
        if (modelConfig.tools && modelConfig.tools.length > 0) {
          delete modelConfig.responseMimeType;
          delete modelConfig.responseSchema;
        }
        
        // Up to 2 attempts per candidate model for transient network issues
        for (let attempt = 1; attempt <= 2; attempt++) {
          const callStart = Date.now();
          try {
            console.info(`[GEMINI PROXY] Attempt ${attempt}/2 with model: ${currentModel}`);
            response = await ai.models.generateContent({
              model: currentModel,
              contents,
              config: modelConfig
            });
            console.info(`[GEMINI PROXY] Success with model: ${currentModel}`);
            modelUsed = currentModel;
            modelCooldowns.delete(currentModel);
            quotaTracker.recordSuccess(currentModel, categoryTag, response?.usageMetadata, Date.now() - callStart);
            
            // Lock onto fallback model if needed
            if (currentModel !== candidateModels[0]) {
              activeModelOverride = currentModel;
            }
            break; // Model success
          } catch (err: any) {
            lastErr = err;
            const errMsg = err.message || '';
            const errStatus = err.status || '';
            const isQuota = errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429') || errStatus === '429' || errMsg.includes('quota');
            const isUnavailable = errMsg.includes('503') || errMsg.includes('UNAVAILABLE') || errStatus === '503';
            
            if (isQuota || isUnavailable) {
              if (isQuota) quotaTracker.record429(currentModel, categoryTag);
              const cooldownMs = extractRetryDelayMs(errMsg);
              modelCooldowns.set(currentModel, Date.now() + cooldownMs);
              if (activeModelOverride === currentModel) {
                activeModelOverride = null;
              }
              console.info(`[GEMINI PROXY] Model ${currentModel} ${isQuota ? 'rate limited (429)' : 'temporarily busy (503)'}. Switching to fallback.`);
              break;
            }
            
            if (errMsg.includes('INVALID_ARGUMENT') || errMsg.includes('NOT_FOUND') || errMsg.includes('400') || errMsg.includes('404') || errStatus === 'INVALID_ARGUMENT') {
              console.info(`[GEMINI PROXY] Model ${currentModel} returned invalid argument. Placing on cooldown.`);
              modelCooldowns.set(currentModel, Date.now() + (12 * 60 * 60 * 1000));
              break;
            }

            console.info(`[GEMINI PROXY] Attempt ${attempt} with model ${currentModel} failed:`, errMsg.substring(0, 100));
            
            if (attempt === 1) {
              await new Promise(resolve => setTimeout(resolve, 300));
            }
          }
        }

        if (response) {
          break; // Overall success
        }

        if (i < candidateModels.length - 1) {
          console.info(`[GEMINI PROXY] Falling back to next model (${candidateModels[i + 1]})...`);
        }
      }

      if (response && response.text) {
        const groundingMetadata = response.candidates?.[0]?.groundingMetadata || null;
        // Cache successful response for future lookups (bounded)
        if (shouldCache) {
          setBoundedCache(searchCache, normalizedKey, {
            text: response.text,
            groundingMetadata,
            timestamp: Date.now()
          }, 300);
        }
        return res.json({ text: response.text, modelUsed, groundingMetadata });
      }

      if (!response) {
        const errMessage = lastErr?.message || '';
        const isQuotaError = errMessage.includes('RESOURCE_EXHAUSTED') || errMessage.includes('429') || errMessage.includes('quota');
        
        if (isQuotaError) {
          return res.status(429).json({
            error: "Quota API Gemini temporairement saturé (429). Aucune donnée factice générée — réessayez dans quelques instants.",
            retryable: true
          });
        }

        throw lastErr || new Error("Failed after maximum retries");
      }

      return res.json({ text: response.text || "" });
    } catch (error: any) {
      console.error("[GEMINI PROXY ERROR]", sanitizeErrorMessage(error?.message));
      res.status(500).json({ 
        error: "Erreur lors de la génération de contenu via le proxy Gemini"
      });
    }
  });

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ 
      status: "ok", 
      time: new Date().toISOString()
    });
  });

  const isValidSpreadsheetId = (id: unknown): id is string =>
    typeof id === "string" && /^[a-zA-Z0-9-_]{10,120}$/.test(id);

  // Google Sheets integration (requires caller OAuth token or authenticated Firebase user)
  app.post("/api/sheets/setup", requireAuth, async (req: AuthRequest, res) => {
    const { title, data } = req.body || {};
    if (!title || typeof title !== "string" || !data || typeof data !== "object") {
      return res.status(400).json({ error: "Paramètres title et data requis." });
    }
    try {
      const sheets = getSheetsClient(req, true);
      const safeTitle = title.slice(0, 120);
      
      // Create a new spreadsheet with explicitly named first sheet
      const spreadsheet = await sheets.spreadsheets.create({
        requestBody: {
          properties: { title: `PredicmasterA Analysis - ${safeTitle}` },
          sheets: [
            {
              properties: {
                title: "Sheet1"
              }
            }
          ]
        }
      });

      const spreadsheetId = spreadsheet.data.spreadsheetId;

      // Prepare the data for the sheet
      const values = [
        ["Variable", "Valeur", "Formule/Note"],
        ...Object.entries(data).slice(0, 200).map(([key, val]: [string, any]) => {
          if (typeof val === "object" && val !== null) {
            return [key, JSON.stringify(val), ""];
          }
          return [key, val, ""];
        })
      ];

      await sheets.spreadsheets.values.update({
        spreadsheetId: spreadsheetId!,
        range: "Sheet1!A1",
        valueInputOption: "RAW",
        requestBody: { values }
      });

      res.json({ spreadsheetId, url: spreadsheet.data.spreadsheetUrl });
    } catch (error: any) {
      console.error("[SHEETS ERROR]", sanitizeErrorMessage(error?.message));
      res.status(401).json({ error: sanitizeErrorMessage(error?.message) || "Erreur Google Sheets." });
    }
  });

  app.get("/api/sheets/:spreadsheetId", requireAuth, async (req: AuthRequest, res) => {
    const { spreadsheetId } = req.params;
    if (!isValidSpreadsheetId(spreadsheetId)) {
      return res.status(400).json({ error: "Identifiant de feuille Google Sheets invalide." });
    }
    try {
      const sheets = getSheetsClient(req, true);
      const spreadsheetInfo = await sheets.spreadsheets.get({ spreadsheetId });
      const sheetName = spreadsheetInfo.data.sheets?.[0]?.properties?.title || "Sheet1";

      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `${sheetName}!A1:C100`
      });
      res.json({ values: response.data.values });
    } catch (error: any) {
      console.error("[SHEETS READ ERROR]", sanitizeErrorMessage(error?.message));
      res.status(401).json({ error: "Impossible de lire la feuille Google Sheets." });
    }
  });

  app.post("/api/sheets/:spreadsheetId/update", requireAuth, async (req: AuthRequest, res) => {
    const { spreadsheetId } = req.params;
    const { range, values } = req.body || {};
    if (!isValidSpreadsheetId(spreadsheetId) || typeof range !== "string" || !Array.isArray(values)) {
      return res.status(400).json({ error: "Paramètres Google Sheets invalides." });
    }
    try {
      const sheets = getSheetsClient(req, true);
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: "USER_ENTERED",
        requestBody: { values }
      });
      res.json({ success: true });
    } catch (error: any) {
      console.error("[SHEETS UPDATE ERROR]", sanitizeErrorMessage(error?.message));
      res.status(401).json({ error: "Impossible de mettre à jour la feuille Google Sheets." });
    }
  });

  // Google Drive Upload skeleton
  app.post("/api/drive/upload", requireAuth, async (req: AuthRequest, res) => {
    if (!req.user?.uid && !req.headers.authorization?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentification requise." });
    }
    res.json({ message: "Drive integration endpoint ready - requires OAuth token handling" });
  });

  // Chatbot proxy
  app.post("/api/gemini/chat", requireAuth, aiRateLimit, async (req, res) => {
    const { message, history, systemInstruction, useSearch, useUrlContext, model, thinkingLevel, noLiteFallback, forceRefresh, usageTag } = req.body;
    const chatCategory = typeof usageTag === "string" && usageTag.trim() ? usageTag.trim() : "chat_assistant";
    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "message is required" });
    }
    const isForceRefresh = Boolean(forceRefresh || req.headers['x-force-refresh'] === 'true');
    try {
      const ai = getAiClient();

      // Enrich automatically via Cheerio MCP if public URLs are present in the user query
      const cheerioEnrichment = await enrichPromptWithCheerioUrls(message).catch(() => ({ contextBlock: "", scrapedUrls: [] }));
      const hasUrlsInMessage = /https?:\/\/[^\s<>"')\]]+/i.test(message);

      const enrichedMessage = cheerioEnrichment.contextBlock
        ? `${message}${cheerioEnrichment.contextBlock}`
        : message;
      
      const contents: any[] = [];
      if (history && Array.isArray(history)) {
        for (const m of history) {
          contents.push({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{ text: m.content }]
          });
        }
      }
      contents.push({
        role: 'user',
        parts: [{ text: enrichedMessage }]
      });

      const now = new Date();
      const currentDateStr = now.toLocaleDateString("fr-FR", {
        weekday: "long", day: "2-digit", month: "long", year: "numeric"
      });
      const currentYear = now.getFullYear();
      const currentSeason = `${currentYear - 1}/${currentYear}`;

      const AUDIT_INSTRUCTION_TEMPLATE = `CONTEXTE TEMPOREL RÉEL ACTUEL : Nous sommes aujourd'hui le ${currentDateStr} (Saison en cours : ${currentSeason} / ${currentYear}).

${MASTER_PROMPT_TOTALS_ENGINE}`;

      const config: any = {
        systemInstruction: systemInstruction || AUDIT_INSTRUCTION_TEMPLATE
      };

      const validThinkingLevels = new Set(['LOW', 'MEDIUM', 'HIGH', 'XHIGH', 'MINIMAL']);
      if (typeof thinkingLevel === 'string' && validThinkingLevels.has(thinkingLevel.toUpperCase())) {
        config.thinkingConfig = { thinkingLevel: thinkingLevel.toUpperCase() };
      }

      const shouldUseSearch = useSearch !== false;
      const shouldUseUrlContext = Boolean(useUrlContext || hasUrlsInMessage);
      const chatTools: any[] = [];
      if (shouldUseSearch) chatTools.push({ googleSearch: {} });
      if (shouldUseUrlContext) chatTools.push({ urlContext: {} });
      if (chatTools.length > 0) {
        config.tools = chatTools;
      }

      const requestedModel =
        model === 'gemini-3.5-flash-lite'
          ? 'gemini-3.5-flash-lite'
          : 'gemini-4-hydrogen';

      const chatCacheKey = `chat_${requestedModel}_${shouldUseSearch}_${normalizeCacheKey(message)}`;
      if (isForceRefresh) {
        searchCache.delete(chatCacheKey);
        modelCooldowns.clear();
      } else {
        const cached = searchCache.get(chatCacheKey);
        if (cached && (Date.now() - cached.timestamp < CACHE_TTL)) {
          quotaTracker.recordCacheHit(requestedModel, chatCategory);
          console.info(`[CHATBOT PROXY] Cache HIT: Serving cached audit for ${chatCacheKey}`);
          return res.json({ reply: cached.text, groundingMetadata: cached.groundingMetadata || null, sources: cached.sources || [], cached: true });
        }
      }

      const currentMs = Date.now();
      for (const [m, expiry] of modelCooldowns.entries()) {
        if (expiry <= currentMs) modelCooldowns.delete(m);
      }

      const preventLite = Boolean(noLiteFallback || shouldUseSearch);
      const ALL_CHAT_MODELS = (preventLite
        ? [requestedModel, 'gemini-4-hydrogen']
        : [requestedModel, 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']
      ).filter((m, idx, arr) => arr.indexOf(m) === idx);

      const CANDIDATE_CHAT_MODELS = ALL_CHAT_MODELS.filter(m => !modelCooldowns.has(m));
      const effectiveChatModels = CANDIDATE_CHAT_MODELS.length > 0 ? CANDIDATE_CHAT_MODELS : ALL_CHAT_MODELS;

      let response: any = null;
      let lastError: any = null;

      for (let i = 0; i < effectiveChatModels.length; i++) {
        const modelName = effectiveChatModels[i];
        const modelConfig: any = {
          ...config,
          ...(config.thinkingConfig ? { thinkingConfig: { ...config.thinkingConfig } } : {})
        };
        if (modelName.startsWith('gemini-4')) {
          delete modelConfig.temperature;
          delete modelConfig.topP;
          delete modelConfig.topK;
          delete modelConfig.candidateCount;
          if (modelConfig.thinkingConfig) {
            delete modelConfig.thinkingConfig.thinkingBudget;
            if (modelConfig.thinkingConfig.thinkingLevel === 'MINIMAL') {
              modelConfig.thinkingConfig.thinkingLevel = 'LOW';
            }
          }
        } else if (modelName.startsWith('gemini-3') && modelConfig.thinkingConfig?.thinkingLevel === 'XHIGH') {
          modelConfig.thinkingConfig.thinkingLevel = 'HIGH';
        }

        const callStart = Date.now();
        try {
          response = await ai.models.generateContent({
            model: modelName,
            contents,
            config: modelConfig
          });
          if (response && response.text) {
            modelCooldowns.delete(modelName);
            quotaTracker.recordSuccess(modelName, chatCategory, response?.usageMetadata, Date.now() - callStart);
            break;
          }
        } catch (err: any) {
          lastError = err;
          const errMsg = typeof err === 'string' ? err : (err?.message || JSON.stringify(err) || '');
          const isQuota = errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429') || errMsg.includes('quota');
          const isUnavailable = errMsg.includes('503') || errMsg.includes('UNAVAILABLE');

          if (isQuota || isUnavailable) {
            if (isQuota) quotaTracker.record429(modelName, chatCategory);
            modelCooldowns.set(modelName, Date.now() + extractRetryDelayMs(errMsg));
            console.info(`[CHATBOT PROXY] Model ${modelName} ${isQuota ? 'reached quota limit (429)' : 'temporarily busy (503)'}. Switching to fallback model.`);
            continue;
          }
          console.info(`[CHATBOT PROXY] Model ${modelName} attempt error:`, errMsg.substring(0, 100));
        }
      }

      let reply = response?.text || "";
      const groundingMetadata = response?.candidates?.[0]?.groundingMetadata || null;

      // Extract sources from grounding metadata + Cheerio MCP scraped URLs
      const extractedSources: { title: string; url: string }[] = [...cheerioEnrichment.scrapedUrls];
      if (groundingMetadata?.groundingChunks) {
        for (const chunk of groundingMetadata.groundingChunks) {
          if (chunk.web?.uri) {
            extractedSources.push({
              title: chunk.web.title || "Source Google Search",
              url: chunk.web.uri
            });
          }
        }
      }

      // If sources were found and not already appended in text, append a Sources section to reply
      if (extractedSources.length > 0 && reply && !reply.toLowerCase().includes("6. sources de données") && !reply.toLowerCase().includes("sources google search")) {
        reply += "\n\n### 🔗 Sources de Données Web (Google Search)\n";
        const uniqueSources = Array.from(new Set(extractedSources.map(s => s.url)))
          .map(url => extractedSources.find(s => s.url === url)!);
        uniqueSources.forEach(s => {
          reply += `- [${s.title}](${s.url})\n`;
        });
      }

      if (!reply) {
        const errMsg = lastError?.message || '';
        const isQuota = errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429');
        return res.status(isQuota ? 429 : 503).json({
          error: isQuota
            ? "Quota API Gemini temporairement saturé (429). Aucune donnée factice générée."
            : "Impossible de générer une réponse vérifiée pour le moment.",
          retryable: true
        });
      }

      // Cache the result for future identical requests (bounded)
      setBoundedCache(searchCache, chatCacheKey, {
        text: reply,
        groundingMetadata,
        sources: extractedSources,
        timestamp: Date.now()
      }, 300);

      res.json({ reply, groundingMetadata, sources: extractedSources });
    } catch (error: any) {
      console.error("[CHATBOT PROXY ERROR]", sanitizeErrorMessage(error?.message));
      res.status(500).json({ error: "Erreur lors de la réponse de l'assistant IA." });
    }
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // DIRECT SPORTS APIS & HTML PARSING (FOOTBALL-DATA, API-FOOTBALL, THE ODDS API)
  // ══════════════════════════════════════════════════════════════════════════════
  
  // Status check for configured sports APIs
  app.get("/api/sports/status", (req, res) => {
    res.json(getSportsApisStatus());
  });

  // Unified sports data aggregator for a specific match
  app.get("/api/sports/match-data", sportsRateLimit, async (req, res) => {
    const { home, away, sport } = req.query;
    if (!home || !away || !String(home).trim() || !String(away).trim()) {
      return res.json({ message: "En attente des deux équipes", apiFootball: null, theOddsApi: null });
    }
    try {
      const data = await aggregateSportsData(String(home), String(away), sport ? String(sport) : "football");
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Erreur lors de l'agrégation des données sportives." });
    }
  });

  // Real-time SSE endpoint streaming live match collection milestones
  app.get("/api/sports/match-data/stream", sportsRateLimit, async (req, res) => {
    const home = String(req.query.home || "").trim();
    const away = String(req.query.away || "").trim();
    const sport = String(req.query.sport || "football").trim();
    if (!home || !away) {
      return res.status(400).json({ error: "Les paramètres home et away sont requis." });
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let closed = false;
    req.on("close", () => {
      closed = true;
    });

    const sendEvent = (event: string, data: unknown) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const data = await aggregateSportsData(home, away, sport, (stage, label, detail) => {
        sendEvent("progress", { stage, label, detail, timestamp: Date.now() });
      });
      sendEvent("result", data);
      if (!closed && !res.writableEnded) res.end();
    } catch (error: any) {
      sendEvent("error", { error: error?.message || "Erreur lors de la collecte temps réel." });
      if (!closed && !res.writableEnded) res.end();
    }
  });

  // Deterministic ESPN Bet Settlement endpoint (zero AI quota consumed when official ESPN score exists)
  app.post("/api/bets/settle-check", sportsRateLimit, async (req, res) => {
    const { matchName, sport, prediction, timestamp } = req.body || {};
    if (!matchName || !prediction) {
      return res.status(400).json({ error: "matchName et prediction sont requis." });
    }
    try {
      const espn = new EspnPublicClient();
      const outcome = await espn.settleBetFromEspn({
        matchName: String(matchName),
        sport: String(sport || "football"),
        prediction: String(prediction),
        timestamp: typeof timestamp === "number" ? timestamp : undefined
      });
      return res.json(outcome);
    } catch (err: any) {
      return res.json({ settled: false, status: "pending", reason: err?.message || "ESPN indisponible" });
    }
  });

  // 1. Football-Data.org proxy endpoints (strict parameter validation)
  app.get("/api/sports/football-data/competitions", sportsRateLimit, async (_req, res) => {
    try {
      const client = new FootballDataOrgClient();
      const data = await client.getCompetitions();
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: sanitizeErrorMessage(error?.message) });
    }
  });

  app.get("/api/sports/football-data/standings/:competition", sportsRateLimit, async (req, res) => {
    const comp = String(req.params.competition || "").trim();
    if (!/^[A-Za-z0-9_-]{1,24}$/.test(comp)) {
      return res.status(400).json({ error: "Code de compétition invalide." });
    }
    try {
      const client = new FootballDataOrgClient();
      const data = await client.getStandings(comp);
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: sanitizeErrorMessage(error?.message) });
    }
  });

  app.get("/api/sports/football-data/teams/:teamId/matches", sportsRateLimit, async (req, res) => {
    const teamId = String(req.params.teamId || "").trim();
    if (!/^\d{1,12}$/.test(teamId)) {
      return res.status(400).json({ error: "Identifiant d'équipe invalide." });
    }
    const rawLimit = req.query.limit ? Number(req.query.limit) : 10;
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 50 ? rawLimit : 10;
    try {
      const client = new FootballDataOrgClient();
      const data = await client.getTeamMatches(teamId, limit);
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: sanitizeErrorMessage(error?.message) });
    }
  });

  // 2. API-Football (API-Sports) proxy endpoints
  app.get("/api/sports/api-football/teams/search", sportsRateLimit, async (req, res) => {
    const { name } = req.query;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Nom d'équipe manquant." });
    }
    try {
      const client = new ApiFootballClient();
      const teams = await client.searchTeam(name.trim().slice(0, 80));
      res.json(teams);
    } catch (error: any) {
      res.status(500).json({ error: sanitizeErrorMessage(error?.message) });
    }
  });

  app.get("/api/sports/api-football/injuries", sportsRateLimit, async (req, res) => {
    const { teamId, fixtureId } = req.query;
    const parsedTeamId = teamId !== undefined ? Number(teamId) : undefined;
    const parsedFixtureId = fixtureId !== undefined ? Number(fixtureId) : undefined;
    if (
      (parsedTeamId !== undefined && (!Number.isInteger(parsedTeamId) || parsedTeamId <= 0)) ||
      (parsedFixtureId !== undefined && (!Number.isInteger(parsedFixtureId) || parsedFixtureId <= 0))
    ) {
      return res.status(400).json({ error: "Identifiants teamId/fixtureId invalides." });
    }
    try {
      const client = new ApiFootballClient();
      const injuries = await client.getInjuries(parsedTeamId, parsedFixtureId);
      res.json(injuries);
    } catch (error: any) {
      res.status(500).json({ error: sanitizeErrorMessage(error?.message) });
    }
  });

  app.get("/api/sports/api-football/h2h", sportsRateLimit, async (req, res) => {
    const t1 = Number(req.query.team1);
    const t2 = Number(req.query.team2);
    if (!Number.isInteger(t1) || t1 <= 0 || !Number.isInteger(t2) || t2 <= 0) {
      return res.status(400).json({ error: "Identifiants team1 et team2 valides requis." });
    }
    try {
      const client = new ApiFootballClient();
      const h2h = await client.getHeadToHead(t1, t2);
      res.json(h2h);
    } catch (error: any) {
      res.status(500).json({ error: sanitizeErrorMessage(error?.message) });
    }
  });

  // 3. The Odds API proxy endpoints
  app.get("/api/sports/odds", sportsRateLimit, async (req, res) => {
    const { sport, home, away } = req.query;
    const sportKey = sport ? String(sport).trim() : "soccer_epl";
    if (!/^[a-z0-9_]{2,48}$/i.test(sportKey)) {
      return res.status(400).json({ error: "Clé de sport invalide." });
    }
    try {
      const client = new TheOddsApiClient();
      if (home && away) {
        const matchOdds = await client.findOddsForMatch(String(home).slice(0, 80), String(away).slice(0, 80), sportKey);
        return res.json(matchOdds || { message: "Aucune cote trouvée pour ce match." });
      }
      const odds = await client.getOddsForSport(sportKey);
      res.json(odds);
    } catch (error: any) {
      res.status(500).json({ error: sanitizeErrorMessage(error?.message) });
    }
  });

  // 4. Cheerio HTML Table Scraping endpoint
  app.post("/api/sports/scrape", requireAuth, scrapeRateLimit, async (req, res) => {
    const { url, selector } = req.body || {};
    if (!url || typeof url !== "string") return res.status(400).json({ error: "URL manquante." });
    try {
      const scraped = await scrapeHtmlTables(url, typeof selector === "string" ? selector.slice(0, 120) : undefined);
      res.json(scraped);
    } catch (error: any) {
      res.status(400).json({ error: sanitizeErrorMessage(error?.message) });
    }
  });

  // 5. Real Upcoming Fixtures Aggregator (Sports APIs + Google Search Grounding fallback, 30-min cache)
  const upcomingCache = new Map<string, { matches: UpcomingFixtureData[]; timestamp: number }>();
  const UPCOMING_CACHE_TTL = 30 * 60 * 1000;

  app.get("/api/sports/upcoming-matches", sportsRateLimit, async (req, res) => {
    const sport = String(req.query.sport || "football").toLowerCase();
    const today = new Date().toISOString().slice(0, 10);
    const defaultEnd = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const startDate = String(req.query.startDate || today);
    const endDate = String(req.query.endDate || defaultEnd);
    const force = req.query.force === "true";

    const cacheKey = `${sport}__${startDate}__${endDate}`;
    const cached = upcomingCache.get(cacheKey);
    if (!force && cached && Date.now() - cached.timestamp < UPCOMING_CACHE_TTL) {
      return res.json({ matches: cached.matches, cached: true });
    }

    try {
      let matches = await getUpcomingFixtures(sport, startDate, endDate);

      if (matches.length < 3) {
        try {
          const ai = getAiClient();
          const sportLabelMap: Record<string, string> = {
            football: "Football",
            hockey: "Hockey sur glace",
            basketball: "Basketball",
            handball: "Handball",
            rugby: "Rugby",
            tennis: "Tennis (ATP/WTA)"
          };
          const sportName = sportLabelMap[sport] || "Football";
          const prompt = `Recherche web vérifiée (Google Search) des vrais prochains matchs officiels de ${sportName} programmés entre le ${startDate} et le ${endDate} (hors amicaux, hors U21/réserves).
Réponds UNIQUEMENT par un tableau JSON valide (sans texte autour) de maximum 8 matchs réels vérifiés :
[{"homeTeam":"...","awayTeam":"...","competition":"...","date":"YYYY-MM-DD","time":"HH:MM","totalsLine":2.5,"overOdd":1.90,"underOdd":1.90,"bookmaker":"Pinnacle","sourceUrl":"https://..."}]
Si une cote Over/Under n'est pas trouvée, mets null pour totalsLine, overOdd, underOdd, bookmaker. N'invente aucun match.`;

          const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
          for (const m of candidateModels) {
            const callStart = Date.now();
            try {
              const resp = await ai.models.generateContent({
                model: m,
                contents: prompt,
                config: {
                  tools: [{ googleSearch: {} }],
                  thinkingConfig: { thinkingLevel: 'LOW' as any }
                }
              });
              quotaTracker.recordSuccess(m, "explore_upcoming", resp?.usageMetadata, Date.now() - callStart);
              const rawText = resp?.text || "";
              const jsonMatch = rawText.match(/\[[\s\S]*\]/);
              if (jsonMatch) {
                const parsed = JSON.parse(jsonMatch[0]);
                if (Array.isArray(parsed)) {
                  const gChunks = resp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
                  const firstGroundingUrl = gChunks.find((c: any) => c?.web?.uri)?.web?.uri;
                  const normTeam = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(fc|cf|ac|as|sc)\b/gi, "").replace(/[^a-z0-9]/g, "");
                  const validated: UpcomingFixtureData[] = parsed
                    .filter((item: any) => {
                      if (!item || !item.homeTeam || !item.awayTeam || item.homeTeam === item.awayTeam) return false;
                      const comp = String(item.competition || "").toLowerCase();
                      if (/friendly|amical|u19|u21|reserve/.test(comp)) return false;
                      const d = item.date ? String(item.date).slice(0, 10) : "";
                      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
                      if (d < startDate || d > endDate) return false;
                      return true;
                    })
                    .map((item: any, idx: number) => ({
                      id: `search-${sport}-${idx}-${item.date || startDate}`,
                      sport,
                      homeTeam: String(item.homeTeam).trim(),
                      awayTeam: String(item.awayTeam).trim(),
                      competition: String(item.competition || sportName).trim(),
                      date: String(item.date).slice(0, 10),
                      time: item.time ? String(item.time).slice(0, 5) : undefined,
                      totalsLine: typeof item.totalsLine === "number" ? item.totalsLine : undefined,
                      overOdd: typeof item.overOdd === "number" ? item.overOdd : undefined,
                      underOdd: typeof item.underOdd === "number" ? item.underOdd : undefined,
                      bookmaker: item.bookmaker ? String(item.bookmaker) : undefined,
                      sourceUrl: item.sourceUrl || firstGroundingUrl || undefined
                    }));
                  const existingKeys = new Set(matches.map(x => `${normTeam(x.homeTeam)}__${normTeam(x.awayTeam)}__${x.date}`));
                  for (const v of validated) {
                    const k = `${normTeam(v.homeTeam)}__${normTeam(v.awayTeam)}__${v.date}`;
                    if (!existingKeys.has(k)) {
                      matches.push(v);
                      existingKeys.add(k);
                    }
                  }
                  break;
                }
              }
            } catch (upErr: any) {
              const msg = String(upErr?.message || '');
              if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
                quotaTracker.record429(m, "explore_upcoming");
              }
              // Try next model
            }
          }
        } catch {
          // If AI key absent or unavailable, keep API matches only
        }
      }

      setBoundedCache(upcomingCache, cacheKey, { matches, timestamp: Date.now() }, 100);
      return res.json({ matches, cached: false });
    } catch (error: any) {
      return res.status(500).json({ error: "Erreur lors de la récupération des matchs à venir.", matches: [] });
    }
  });
  // History endpoints
  app.get("/api/history", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    if (!isSqlConfigured || !db) {
      return res.json([]);
    }
    try {
      const userHistory = await db.select()
        .from(history)
        .where(eq(history.userId, uid))
        .orderBy(desc(history.createdAt));
      
      const decompressedHistory = userHistory.map((item) => {
        let prediction = item.predictionData;
        if (typeof prediction === "string") {
          const uncompressed = decompressPayload(prediction);
          try {
            prediction = JSON.parse(uncompressed);
          } catch (e) {
            prediction = uncompressed;
          }
        }
        return {
          ...item,
          predictionData: prediction,
        };
      });

      res.json(decompressedHistory);
    } catch (error: any) {
      // Return empty array gracefully if SQL is unreachable
      res.json([]);
    }
  });

  app.post("/api/history", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    const validation = historySchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ error: "Données de l'historique invalides.", details: validation.error.format() });
    }
    const { id, sport, homeTeam, awayTeam, predictionData } = validation.data;
    
    if (!isSqlConfigured || !db) {
      return res.status(201).json({
        id,
        userId: uid,
        sport,
        homeTeam,
        awayTeam,
        predictionData,
        createdAt: new Date(),
      });
    }

    const rawJson = typeof predictionData === 'string' ? predictionData : JSON.stringify(predictionData);
    const compressedData = compressPayload(rawJson);

    try {
      const result = await db.insert(history)
        .values({
          id,
          userId: uid,
          sport,
          homeTeam,
          awayTeam,
          predictionData: compressedData,
        })
        .onConflictDoUpdate({
          target: history.id,
          set: {
            sport,
            homeTeam,
            awayTeam,
            predictionData: compressedData,
          }
        })
        .returning();
      
      const savedItem = result[0];
      res.status(201).json({
        ...savedItem,
        predictionData, // return raw to avoid client decompression
      });
    } catch (error: any) {
      // Return 201 with payload so offline/client flow succeeds (Firestore is primary)
      res.status(201).json({
        id,
        userId: uid,
        sport,
        homeTeam,
        awayTeam,
        predictionData,
        createdAt: new Date(),
      });
    }
  });

  app.delete("/api/history/:id", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    const id = req.params.id;
    if (!id) {
      return res.status(400).json({ error: "ID invalide." });
    }
    if (!isSqlConfigured || !db) {
      return res.json({ success: true });
    }
    try {
      await db.delete(history)
        .where(and(eq(history.id, id), eq(history.userId, uid)));
      res.json({ success: true });
    } catch (error: any) {
      res.json({ success: true });
    }
  });

  // Bets endpoints
  app.get("/api/bets", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    if (!isSqlConfigured || !db) {
      return res.json([]);
    }
    try {
      const userBets = await db.select()
        .from(bets)
        .where(eq(bets.userId, uid))
        .orderBy(desc(bets.createdAt));
      res.json(userBets);
    } catch (error: any) {
      res.json([]);
    }
  });

  app.post("/api/bets", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    const validation = betSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ error: "Données du pari invalides.", details: validation.error.format() });
    }
    const { id, matchName, sport, odds, stake, betType, prediction, status } = validation.data;
    
    if (!isSqlConfigured || !db) {
      return res.status(201).json({
        id,
        userId: uid,
        matchName,
        sport,
        odds: odds.toString(),
        stake: stake.toString(),
        betType,
        prediction,
        status: status || 'pending',
        createdAt: new Date(),
      });
    }

    try {
      const result = await db.insert(bets)
        .values({
          id,
          userId: uid,
          matchName,
          sport,
          odds: odds.toString(),
          stake: stake.toString(),
          betType,
          prediction,
          status: status || 'pending',
        })
        .onConflictDoUpdate({
          target: bets.id,
          set: {
            status: status || 'pending',
            odds: odds.toString(),
            stake: stake.toString(),
            betType,
            prediction,
          }
        })
        .returning();
      res.status(201).json(result[0]);
    } catch (error: any) {
      res.status(201).json({
        id,
        userId: uid,
        matchName,
        sport,
        odds: odds.toString(),
        stake: stake.toString(),
        betType,
        prediction,
        status: status || 'pending',
        createdAt: new Date(),
      });
    }
  });

  app.put("/api/bets/:id", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    const id = req.params.id;
    const { status } = req.body;
    if (!id || !status) {
      return res.status(400).json({ error: "Paramètres invalides." });
    }
    if (!isSqlConfigured || !db) {
      return res.json({ id, status });
    }
    try {
      const result = await db.update(bets)
        .set({ status })
        .where(and(eq(bets.id, id), eq(bets.userId, uid)))
        .returning();
      res.json(result[0]);
    } catch (error: any) {
      res.json({ id, status });
    }
  });

  app.delete("/api/bets/:id", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    const id = req.params.id;
    if (!id) {
      return res.status(400).json({ error: "ID invalide." });
    }
    if (!isSqlConfigured || !db) {
      return res.json({ success: true });
    }
    try {
      await db.delete(bets)
        .where(and(eq(bets.id, id), eq(bets.userId, uid)));
      res.json({ success: true });
    } catch (error: any) {
      res.json({ success: true });
    }
  });

  // Bankroll endpoints
  app.get("/api/bankroll", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    if (!isSqlConfigured || !db) {
      return res.json({
        userId: uid,
        initialBalance: "1000.00",
        currentBalance: "1000.00",
        currency: "EUR",
      });
    }
    try {
      const userBankroll = await db.select()
        .from(bankroll)
        .where(eq(bankroll.userId, uid));
      if (userBankroll.length === 0) {
        const defaultBankroll = await db.insert(bankroll)
          .values({
            userId: uid,
            initialBalance: "1000.00",
            currentBalance: "1000.00",
            currency: "EUR",
          })
          .returning();
        return res.json(defaultBankroll[0]);
      }
      res.json(userBankroll[0]);
    } catch (error: any) {
      res.json({
        userId: uid,
        initialBalance: "1000.00",
        currentBalance: "1000.00",
        currency: "EUR",
      });
    }
  });

  app.post("/api/bankroll", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    const validation = bankrollSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ error: "Données de la bankroll invalides.", details: validation.error.format() });
    }
    const { initialBalance, currentBalance, currency } = validation.data;
    
    if (!isSqlConfigured || !db) {
      return res.json({
        userId: uid,
        initialBalance: initialBalance !== undefined ? initialBalance.toString() : "1000.00",
        currentBalance: currentBalance !== undefined ? currentBalance.toString() : "1000.00",
        currency: currency || "EUR",
      });
    }

    try {
      const result = await db.insert(bankroll)
        .values({
          userId: uid,
          initialBalance: initialBalance !== undefined ? initialBalance.toString() : "1000.00",
          currentBalance: currentBalance !== undefined ? currentBalance.toString() : "1000.00",
          currency: currency || "EUR",
        })
        .onConflictDoUpdate({
          target: bankroll.userId,
          set: {
            initialBalance: initialBalance !== undefined ? initialBalance.toString() : undefined,
            currentBalance: currentBalance !== undefined ? currentBalance.toString() : undefined,
            currency: currency || undefined,
            updatedAt: new Date(),
          },
        })
        .returning();
      res.json(result[0]);
    } catch (error: any) {
      res.json({
        userId: uid,
        initialBalance: initialBalance !== undefined ? initialBalance.toString() : "1000.00",
        currentBalance: currentBalance !== undefined ? currentBalance.toString() : "1000.00",
        currency: currency || "EUR",
      });
    }
  });

  // Analysis Logs endpoints
  app.get("/api/logs", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    if (!isSqlConfigured || !db) {
      return res.json([]);
    }
    try {
      const userLogs = await db.select()
        .from(analysisLogs)
        .where(eq(analysisLogs.userId, uid))
        .orderBy(desc(analysisLogs.createdAt));
      res.json(userLogs);
    } catch (error: any) {
      res.json([]);
    }
  });

  app.post("/api/logs", requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: "Authentification requise." });
    const { id, matchName, logContent } = req.body;
    if (!id || !matchName || !logContent) {
      return res.status(400).json({ error: "Paramètres manquants pour les logs (id, matchName, logContent)." });
    }
    if (!isSqlConfigured || !db) {
      return res.status(201).json({ id, userId: uid, matchName, logContent });
    }
    try {
      const result = await db.insert(analysisLogs)
        .values({
          id,
          userId: uid,
          matchName,
          logContent: typeof logContent === 'string' ? logContent : JSON.stringify(logContent),
        })
        .onConflictDoUpdate({
          target: analysisLogs.id,
          set: {
            matchName,
            logContent: typeof logContent === 'string' ? logContent : JSON.stringify(logContent),
          }
        })
        .returning();
      res.status(201).json(result[0]);
    } catch (error: any) {
      res.status(201).json({ id, userId: uid, matchName, logContent });
    }
  });

  // --- EMBEDDING-BASED TEAM NAME STANDARDIZATION ---
  const CANONICAL_FOOTBALL_TEAMS = [
    "Paris Saint-Germain", "Real Madrid", "FC Barcelona", "Bayern Munich",
    "Manchester City", "Manchester United", "Arsenal", "Liverpool", "Chelsea",
    "Juventus", "AC Milan", "Inter Milan", "Atletico Madrid", "Borussia Dortmund",
    "Marseille", "Lyon", "Monaco", "Napoli", "AS Roma", "Tottenham Hotspur",
    "Sporting CP", "Benfica", "FC Porto", "Ajax", "PSV Eindhoven", "Aston Villa",
    "Newcastle United", "Bayer Leverkusen", "Atalanta", "Stade Brestois", "Lille OSC",
    "OGC Nice", "RC Lens", "Stade Rennais"
  ];

  const CANONICAL_BASKETBALL_TEAMS = [
    "Boston Celtics", "Los Angeles Lakers", "Golden State Warriors", "Miami Heat",
    "Milwaukee Bucks", "Phoenix Suns", "Dallas Mavericks", "Denver Nuggets",
    "Philadelphia 76ers", "Brooklyn Nets", "New York Knicks", "Los Angeles Clippers",
    "Chicago Bulls", "Toronto Raptors", "Cleveland Cavaliers", "Memphis Grizzlies",
    "Sacramento Kings", "Atlanta Hawks", "Minnesota Timberwolves", "Oklahoma City Thunder",
    "Indiana Pacers", "New Orleans Pelicans", "San Antonio Spurs", "Houston Rockets",
    "Real Madrid Basket", "FC Barcelona Basket", "Olympiacos BC", "Panathinaikos BC",
    "Fenerbahce Beko", "Monaco Basket", "Anadolu Efes", "Maccabi Tel Aviv", "LDLC ASVEL"
  ];

  let footballEmbeddingsCache: { [team: string]: number[] } | null = null;
  let basketballEmbeddingsCache: { [team: string]: number[] } | null = null;

  function dotProduct(a: number[], b: number[]): number {
    let sum = 0;
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }

  async function getCanonicalEmbeddings(sport: string) {
    const isBasketball = sport.toLowerCase().includes("basket");
    const cache = isBasketball ? basketballEmbeddingsCache : footballEmbeddingsCache;
    if (cache) return cache;

    const teams = isBasketball ? CANONICAL_BASKETBALL_TEAMS : CANONICAL_FOOTBALL_TEAMS;
    const newCache: { [team: string]: number[] } = {};

    console.info(`[Embeddings] Initializing canonical embeddings for ${sport}...`);
    const ai = getAiClient();

    const chunkSize = 10;
    for (let i = 0; i < teams.length; i += chunkSize) {
      const chunk = teams.slice(i, i + chunkSize);
      try {
        const promises = chunk.map(async (team) => {
          const response: any = await ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: team,
          });
          if (response.embedding?.values) {
            newCache[team] = response.embedding.values;
          }
        });
        await Promise.all(promises);
      } catch (err) {
        console.error(`[Embeddings] Error generating embedding chunk for canonical teams:`, err);
      }
    }

    if (isBasketball) {
      basketballEmbeddingsCache = newCache;
    } else {
      footballEmbeddingsCache = newCache;
    }

    return newCache;
  }

  async function findClosestTeam(inputTeam: string, sport: string): Promise<{ name: string; similarity: number }> {
    if (!inputTeam || typeof inputTeam !== 'string' || !inputTeam.trim()) {
      return { name: inputTeam, similarity: 0.0 };
    }
    
    const canonicalEmbeddings = await getCanonicalEmbeddings(sport);
    
    // Check exact match (case-insensitive)
    const exactMatch = Object.keys(canonicalEmbeddings).find(
      t => t.toLowerCase() === inputTeam.trim().toLowerCase()
    );
    if (exactMatch) {
      return { name: exactMatch, similarity: 1.0 };
    }

    // Call Gemini embed model
    const ai = getAiClient();
    const response: any = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: inputTeam.trim(),
    });

    const inputVector = response.embedding?.values;
    if (!inputVector) {
      return { name: inputTeam, similarity: 0.0 };
    }

    let bestTeam = inputTeam;
    let bestSim = 0.0;

    for (const [canonicalTeam, canonicalVector] of Object.entries(canonicalEmbeddings)) {
      const sim = dotProduct(inputVector, canonicalVector);
      if (sim > bestSim) {
        bestSim = sim;
        bestTeam = canonicalTeam;
      }
    }

    return { name: bestTeam, similarity: bestSim };
  }

  app.post("/api/embeddings/standardize", requireAuth, async (req: AuthRequest, res) => {
    const { homeTeam, awayTeam, sport } = req.body;
    if (!homeTeam || !awayTeam) {
      return res.status(400).json({ error: "homeTeam et awayTeam sont requis pour la standardisation." });
    }

    try {
      const currentSport = sport || 'football';
      const [matchedHome, matchedAway] = await Promise.all([
        findClosestTeam(homeTeam, currentSport),
        findClosestTeam(awayTeam, currentSport)
      ]);

      const SIMILARITY_THRESHOLD = 0.75;

      const finalHome = matchedHome.similarity >= SIMILARITY_THRESHOLD ? matchedHome.name : homeTeam;
      const finalAway = matchedAway.similarity >= SIMILARITY_THRESHOLD ? matchedAway.name : awayTeam;

      res.json({
        original: { homeTeam, awayTeam },
        standardized: { homeTeam: finalHome, awayTeam: finalAway },
        matches: {
          home: matchedHome,
          away: matchedAway
        },
        thresholdApplied: SIMILARITY_THRESHOLD
      });
    } catch (err: any) {
      console.error("[POST STANDARDIZE EMBEDDINGS ERROR]", err);
      // Fail gracefully: return the input names if the embedding service fails
      res.json({
        original: { homeTeam, awayTeam },
        standardized: { homeTeam, awayTeam },
        error: err.message || "Failed to embed content",
        fallback: true
      });
    }
  });

  // HTML scraping endpoint (DNS & manual-redirect SSRF-protected fetch)
  app.post("/api/scrape/html", requireAuth, scrapeRateLimit, async (req, res) => {
    const { url } = req.body || {};
    if (!url || typeof url !== "string") {
      return res.status(400).json({ error: "L'URL est requise" });
    }

    try {
      const fetched = await safeFetchPublicUrl(url, {
        timeoutMs: 8000,
        maxRedirects: 4,
        maxBytes: 2 * 1024 * 1024
      });

      let cleanText = fetched.bodyText
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
        .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
        .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, "")
        .replace(/<head\b[^<]*(?:(?!<\/head>)<[^<]*)*<\/head>/gi, "")
        .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, "")
        .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, "")
        .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, "");

      cleanText = cleanText.replace(/\s+/g, " ").trim().substring(0, 60000);

      res.json({ text: cleanText, finalUrl: fetched.finalUrl || url, scraperApiUsed: false });
    } catch (err: any) {
      console.error("[SCRAPER ERROR]", sanitizeErrorMessage(err?.message));
      res.status(400).json({ error: sanitizeErrorMessage(err?.message) || "Impossible de récupérer l'URL demandée." });
    }
  });

  // Centralized OpenAI Parsing Endpoint for text or query (Gemini is strictly disabled for web data parsing)
  app.post("/api/scrape/parse", requireAuth, async (req, res) => {
    const { text, targetTeam, sport } = req.body;
    const openAiApiKey = process.env.OPENAI_API_KEY;

    if (!openAiApiKey || openAiApiKey === "your-openai-api-key" || openAiApiKey === "DISABLED") {
      return res.status(403).json({
        error: "Clé API OpenAI manquante.",
        requiresOpenAiKey: true,
        message: "Conformément à vos directives de sécurité, la collecte de statistiques par Gemini ou d'autres moteurs tiers a été désactivée. Veuillez configurer votre 'OPENAI_API_KEY' dans les Paramètres / Secrets pour activer l'extraction par OpenAI GPT."
      });
    }

    try {
      const promptText = `
Tu es l'agent d'extraction de scores sportifs expert de SmartPick, propulsé par OpenAI GPT.
Ta mission est d'extraire la liste des derniers matchs joués par l'équipe : "${targetTeam}" (Sport: ${sport || "Football"}) à partir des données brutes récoltées fournies ci-dessous.

Isole précisément les matchs officiels joués par l'équipe "${targetTeam}" et extrais-en les 10 derniers matchs les plus récents (du plus récent au plus ancien).
ÉLIMINE STRICTEMENT tous les matchs amicaux (Club Friendlies, etc.).

Pour CHAQUE match de l'équipe "${targetTeam}" :
1. Détermine la date exacte (format YYYY-MM-DD, ex: "2026-02-18").
2. Identifie l'adversaire de l'équipe "${targetTeam}".
3. Détermine si l'équipe "${targetTeam}" jouait à domicile ("isHome": true) ou à l'extérieur ("isHome": false).
4. Extrais le score final FT (temps réglementaire) :
   - "goalsScored" : Buts marqués par l'équipe "${targetTeam}" à la fin du match.
   - "goalsConceded" : Buts encaissés par l'équipe "${targetTeam}" à la fin du match.
   - "score" : Le score FT au format "Buts_Domicile-Buts_Exterieur" (par exemple "2-1"). Attention : ce format de score doit TOUJOURS mettre les buts de l'équipe à Domicile à gauche, et ceux de l'équipe à l'Extérieur à droite !
5. Extrais le score à la mi-temps 1 (MT1 / HT) :
   - Le format doit être "Buts_Domicile-Buts_Exterieur" (ex: "1-0").
   - Si les scores par mi-temps ne sont pas présents, essaie de les déduire de manière cohérente.
6. Extrais le score de la seconde mi-temps 2 (MT2) (buts marqués uniquement lors de la seconde mi-temps, c'est-à-dire FT - MT1) :
   - Le format doit être "Buts_Domicile-Buts_Exterieur" (ex: "1-1").
   - N'oublie pas : MT1 + MT2 = FT de manière exacte.
7. Évalue le résultat pour l'équipe "${targetTeam}" : "W" (Victoire), "D" (Nul), "L" (Défaite).

Données récoltées :
${text}

Rends uniquement un objet JSON contenant la clé "matches" avec le tableau d'objets décrits ci-dessus.
      `;

      console.info(`[OPENAI PARSE] Parsing sports text logs for ${targetTeam} using OpenAI...`);
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${openAiApiKey}`
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: "Tu es un extracteur de données sportives ultra-précis au format JSON." },
            { role: "user", content: promptText }
          ],
          response_format: { type: "json_object" },
          temperature: 0.1
        })
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error?.message || `L'API OpenAI a retourné un statut ${response.status}`);
      }

      const responseData = await response.json();
      const content = responseData.choices[0]?.message?.content;
      res.json(JSON.parse(content));
    } catch (err: any) {
      console.error("[OPENAI PARSE ERROR]", err);
      res.status(500).json({ error: "L'extraction OpenAI a échoué.", details: err.message });
    }
  });

  // Multimodal image analyzer for sport screenshots (scoped 15mb JSON limit)
  app.post("/api/scrape/image", express.json({ limit: "15mb" }), requireAuth, scrapeRateLimit, async (req, res) => {
    const { images, sport, targetTeam } = req.body;
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: "Au moins une image au format base64 est requise." });
    }

    const openAiApiKey = process.env.OPENAI_API_KEY;
    if (!openAiApiKey || openAiApiKey === "your-openai-api-key" || openAiApiKey === "DISABLED") {
      return res.status(403).json({
        error: "Clé API OpenAI manquante.",
        requiresOpenAiKey: true,
        message: "Conformément à vos directives de sécurité, la collecte de statistiques par Gemini ou d'autres moteurs tiers a été désactivée. Veuillez configurer votre 'OPENAI_API_KEY' dans les Paramètres / Secrets pour activer l'extraction par OpenAI GPT."
      });
    }

    try {
      // Format images for OpenAI's Vision model payload
      const formattedImages = images.map((img: string) => {
        let base64Data = img;
        if (img.startsWith("data:")) {
          // Keep base64 format intact
          base64Data = img;
        } else {
          base64Data = `data:image/png;base64,${img}`;
        }
        return {
          type: "image_url",
          image_url: {
            url: base64Data
          }
        };
      });

      const promptText = `
Tu es l'analyste sportif expert et agent de scraping multimodal de SmartPick, fonctionnant exclusivement via OpenAI GPT.
On t'a fourni des captures d'écran de l'application de paris sportifs 1XBet.

ÉTAPE 1 : Analyse la ou les captures d'écran de 1XBet et identifie :
- L'équipe cible (Domicile / Extérieur) et l'adversaire s'ils sont visibles.
- Les statistiques clés affichées, les cotes de 1XBet, ou la dynamique actuelle.

ÉTAPE 2 : Extrais ou déduis la liste des 10 derniers matchs joués par l'équipe cible "${targetTeam || "l'équipe détectée"}" (Sport: ${sport || "Football"}).
Cherche et complète rigoureusement pour chaque match :
- La date exacte (format YYYY-MM-DD, ex: "2026-02-18").
- L'adversaire.
- Si l'équipe cible jouait à domicile ("isHome": true) ou à l'extérieur ("isHome": false).
- Le score final FT (ex: "2-1") au format "Buts_Domicile-Buts_Exterieur". Attention : ce format de score doit TOUJOURS mettre les buts de l'équipe à Domicile à gauche, et ceux de l'équipe à l'Extérieur à droite !
- Le score de la première mi-temps MT1 (ex: "1-0").
- Le score de la seconde mi-temps MT2 (ex: "1-1") (buts marqués uniquement lors de la seconde mi-temps, c'est-à-dire FT - MT1).
- Assure-toi que la somme arithmétique donne : MT1 + MT2 = FT de manière exacte.
- Le résultat du match pour l'équipe cible: "W" (Victoire), "D" (Nul) ou "L" (Défaite).

Rends un JSON structuré valide contenant obligatoirement :
1. "matches": un tableau de 10 objets de match décrits ci-dessus.
2. "metadata": un objet avec les détails extraits de l'image (detectedTeam, sport, odds, extractedStats).
      `;

      console.info(`[OPENAI IMAGE SCRAPER] Analyzing ${images.length} screenshots using OpenAI...`);
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${openAiApiKey}`
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: promptText },
                ...formattedImages
              ]
            }
          ],
          response_format: { type: "json_object" },
          temperature: 0.1
        })
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error?.message || `L'API OpenAI a retourné un statut ${response.status}`);
      }

      const responseData = await response.json();
      const content = responseData.choices[0]?.message?.content;
      res.json(JSON.parse(content));
    } catch (err: any) {
      console.error("[OPENAI IMAGE ERROR]", err);
      res.status(500).json({ error: "Impossible d'analyser la capture d'écran.", details: err.message });
    }
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // CHEERIO MCP SERVER (STREAMABLE HTTP + DIRECT TOOL INSPECTION)
  // ══════════════════════════════════════════════════════════════════════════════
  app.get("/api/mcp/cheerio/tools", (_req, res) => {
    res.json({
      name: "smartpick-cheerio-mcp",
      version: "1.0.0",
      transport: "streamable-http",
      endpoint: "/api/mcp/cheerio",
      tools: CHEERIO_MCP_TOOL_CATALOG
    });
  });

  app.post("/api/mcp/cheerio/call", scrapeRateLimit, async (req, res) => {
    const { name, arguments: toolArgs } = req.body || {};
    if (!name || typeof name !== "string") {
      return res.status(400).json({ error: "Le nom de l'outil MCP (name) est requis." });
    }
    try {
      const result = await runCheerioMcpTool(name, toolArgs || {});
      res.json({ ok: true, tool: name, result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || "Erreur d'exécution Cheerio MCP." });
    }
  });

  app.all("/api/mcp/cheerio", async (req, res) => {
    try {
      const mcpServer = createCheerioMcpServer();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined
      });
      res.on("close", () => {
        transport.close().catch(() => {});
        mcpServer.close().catch(() => {});
      });
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err: any) {
      console.error("[CHEERIO MCP HTTP ERROR]", err);
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || "Erreur du serveur Cheerio MCP." });
      }
    }
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // SEO & GOOGLE SEARCH CONSOLE ENDPOINTS (robots.txt, sitemap.xml, verification)
  // ══════════════════════════════════════════════════════════════════════════════
  const resolveBaseUrl = (req: express.Request): string => {
    const appUrl = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
    if (appUrl && appUrl !== "MY_APP_URL" && /^https?:\/\/[a-zA-Z0-9.-]+(:\d{1,5})?/.test(appUrl)) {
      return appUrl;
    }
    const rawProto = ((req.headers["x-forwarded-proto"] as string)?.split(",")[0]?.trim() || req.protocol || "https").toLowerCase();
    const proto = rawProto === "http" ? "http" : "https";
    const rawHost = (req.get("host") || "").trim();
    const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : "localhost:3000";
    return `${proto}://${safeHost}`;
  };

  app.get("/robots.txt", (req, res) => {
    const baseUrl = resolveBaseUrl(req);
    res.type("text/plain").send(
      `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${baseUrl}/sitemap.xml\n`
    );
  });

  app.get("/sitemap.xml", (req, res) => {
    const baseUrl = escapeXmlOrAttr(resolveBaseUrl(req));
    const todayIso = new Date().toISOString().slice(0, 10);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`;
    res.type("application/xml").send(xml);
  });

  app.get(/^\/google([a-zA-Z0-9_-]+)\.html$/, (req, res, next) => {
    const requestedFile = req.path.replace(/^\/+/, "");
    if (requestedFile === "google8503544c23f89d59.html") {
      return res.type("text/html").send("google-site-verification: google8503544c23f89d59.html");
    }
    const configured = (process.env.GOOGLE_SITE_VERIFICATION || "").trim();
    if (!configured) return next();
    const expectedFile = configured.endsWith(".html")
      ? configured
      : configured.startsWith("google")
      ? `${configured}.html`
      : `google${configured}.html`;
    if (requestedFile === expectedFile) {
      return res.type("text/html").send(`google-site-verification: ${escapeXmlOrAttr(expectedFile)}`);
    }
    return next();
  });

  // Centralized Error Handling Middleware
  app.use(errorHandler);

  return app;
}

async function startServer() {
  const app = await createApp();

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (!process.env.VERCEL) {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      const indexPath = path.join(distPath, "index.html");
      const verificationCode = (process.env.GOOGLE_SITE_VERIFICATION || "").trim();
      const baseUrl = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
      if (fs.existsSync(indexPath) && (verificationCode || (baseUrl && baseUrl !== "MY_APP_URL"))) {
        let html = fs.readFileSync(indexPath, "utf-8");
        if (verificationCode) {
          const cleanCode = escapeXmlOrAttr(verificationCode.replace(/^google/i, "").replace(/\.html$/i, ""));
          html = html.replace(
            "</head>",
            `  <meta name="google-site-verification" content="${cleanCode}" />\n  </head>`
          );
        }
        if (baseUrl && baseUrl !== "MY_APP_URL" && /^https?:\/\//i.test(baseUrl)) {
          const safeBaseUrl = escapeXmlOrAttr(baseUrl);
          html = html.replace(
            "</head>",
            `  <link rel="canonical" href="${safeBaseUrl}/" />\n    <meta property="og:url" content="${safeBaseUrl}/" />\n  </head>`
          );
        }
        return res.type("text/html").send(html);
      }
      res.sendFile(indexPath);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[SERVER] Running at http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}
