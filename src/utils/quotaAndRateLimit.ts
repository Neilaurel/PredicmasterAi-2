/**
 * Server-side Sliding Window Rate Limiter & Gemini Model Quota Tracker
 */

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();
  private lastCleanup = Date.now();

  check(key: string, maxRequests: number, windowMs: number, now = Date.now()): RateLimitDecision {
    const cutoff = now - windowMs;
    const raw = this.buckets.get(key) || [];
    const active = raw.filter((ts) => ts > cutoff);

    if (now - this.lastCleanup > Math.max(60_000, windowMs)) {
      this.cleanup(windowMs, now);
    }

    if (active.length >= maxRequests) {
      this.buckets.set(key, active);
      const oldest = active[0] ?? now;
      const resetAt = oldest + windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
      return {
        allowed: false,
        limit: maxRequests,
        remaining: 0,
        resetAt,
        retryAfterSeconds
      };
    }

    active.push(now);
    this.buckets.set(key, active);
    const oldest = active[0] ?? now;
    return {
      allowed: true,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - active.length),
      resetAt: oldest + windowMs,
      retryAfterSeconds: 0
    };
  }

  private cleanup(windowMs: number, now: number) {
    this.lastCleanup = now;
    const cutoff = now - windowMs;
    for (const [k, list] of this.buckets.entries()) {
      const kept = list.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        this.buckets.delete(k);
      } else {
        this.buckets.set(k, kept);
      }
    }
  }
}

export interface ModelCategoryStats {
  requests: number;
  cacheHits: number;
  totalTokens: number;
}

export interface TrackedModelState {
  model: string;
  label: string;
  dailyLimit: number;
  rpmLimit: number;
  requestsToday: number;
  cacheHitsToday: number;
  errors429Today: number;
  promptTokensToday: number;
  outputTokensToday: number;
  totalTokensToday: number;
  rpmTimestamps: number[];
  lastUsedAt: number | null;
  lastLatencyMs: number | null;
}

export interface QuotaModelSnapshot {
  model: string;
  label: string;
  dailyLimit: number;
  requestsToday: number;
  remainingToday: number;
  usagePercent: number;
  rpmLimit: number;
  rpmCurrent: number;
  cacheHitsToday: number;
  cacheSavePercent: number;
  errors429Today: number;
  promptTokensToday: number;
  outputTokensToday: number;
  totalTokensToday: number;
  cooldownRemainingSeconds: number;
  cooldownUntil: number | null;
  lastUsedAt: number | null;
  lastLatencyMs: number | null;
}

export interface QuotaSnapshot {
  dayUtc: string;
  activeModelOverride: string | null;
  cacheEntriesCount: number;
  totalRequestsToday: number;
  totalDailyCapacity: number;
  totalRemainingToday: number;
  totalCacheHitsToday: number;
  cacheSavingsPercent: number;
  totalTokensToday: number;
  models: QuotaModelSnapshot[];
  byCategory: Record<string, ModelCategoryStats>;
  updatedAt: number;
}

export interface UsageMetadataLike {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

const DEFAULT_MODEL_META: Record<string, { label: string; dailyLimit: number; rpmLimit: number }> = {
  'gemini-4-hydrogen': {
    label: 'Gemini 4 Hydrogen',
    dailyLimit: Number(process.env.GEMINI_DAILY_LIMIT_HYDROGEN) || 20,
    rpmLimit: Number(process.env.GEMINI_RPM_LIMIT_HYDROGEN) || 5
  },
  'gemini-3.5-flash-lite': {
    label: 'Gemini 3.5 Flash Lite',
    dailyLimit: Number(process.env.GEMINI_DAILY_LIMIT_LITE) || 20,
    rpmLimit: Number(process.env.GEMINI_RPM_LIMIT_LITE) || 15
  }
};

export class GeminiQuotaTracker {
  private dayUtc: string;
  private models = new Map<string, TrackedModelState>();
  private byCategory: Record<string, ModelCategoryStats> = {};

  constructor(now = Date.now()) {
    this.dayUtc = this.getUtcDay(now);
    this.initDefaultModels();
  }

  private getUtcDay(now = Date.now()): string {
    return new Date(now).toISOString().slice(0, 10);
  }

  private initDefaultModels() {
    for (const [model, meta] of Object.entries(DEFAULT_MODEL_META)) {
      if (!this.models.has(model)) {
        this.models.set(model, {
          model,
          label: meta.label,
          dailyLimit: meta.dailyLimit,
          rpmLimit: meta.rpmLimit,
          requestsToday: 0,
          cacheHitsToday: 0,
          errors429Today: 0,
          promptTokensToday: 0,
          outputTokensToday: 0,
          totalTokensToday: 0,
          rpmTimestamps: [],
          lastUsedAt: null,
          lastLatencyMs: null
        });
      }
    }
  }

  private ensureCurrentDay(now = Date.now()) {
    const currentDay = this.getUtcDay(now);
    if (currentDay !== this.dayUtc) {
      this.dayUtc = currentDay;
      for (const state of this.models.values()) {
        state.requestsToday = 0;
        state.cacheHitsToday = 0;
        state.errors429Today = 0;
        state.promptTokensToday = 0;
        state.outputTokensToday = 0;
        state.totalTokensToday = 0;
        state.rpmTimestamps = [];
        state.lastLatencyMs = null;
      }
      this.byCategory = {};
    }
  }

  private ensureModel(model: string): TrackedModelState {
    const existing = this.models.get(model);
    if (existing) return existing;
    const meta = DEFAULT_MODEL_META[model] || {
      label: model,
      dailyLimit: 20,
      rpmLimit: 10
    };
    const created: TrackedModelState = {
      model,
      label: meta.label,
      dailyLimit: meta.dailyLimit,
      rpmLimit: meta.rpmLimit,
      requestsToday: 0,
      cacheHitsToday: 0,
      errors429Today: 0,
      promptTokensToday: 0,
      outputTokensToday: 0,
      totalTokensToday: 0,
      rpmTimestamps: [],
      lastUsedAt: null,
      lastLatencyMs: null
    };
    this.models.set(model, created);
    return created;
  }

  private ensureCategory(category?: string): ModelCategoryStats {
    const key = (category || 'autre').trim() || 'autre';
    if (!this.byCategory[key]) {
      this.byCategory[key] = { requests: 0, cacheHits: 0, totalTokens: 0 };
    }
    return this.byCategory[key];
  }

  recordCacheHit(model: string, category = 'autre', now = Date.now()) {
    this.ensureCurrentDay(now);
    const m = this.ensureModel(model || 'gemini-4-hydrogen');
    m.cacheHitsToday += 1;
    const cat = this.ensureCategory(category);
    cat.cacheHits += 1;
  }

  recordSuccess(
    model: string,
    category = 'autre',
    usageMetadata?: UsageMetadataLike | null,
    latencyMs?: number,
    now = Date.now()
  ) {
    this.ensureCurrentDay(now);
    const m = this.ensureModel(model);
    m.requestsToday += 1;
    m.lastUsedAt = now;
    if (typeof latencyMs === 'number' && Number.isFinite(latencyMs)) {
      m.lastLatencyMs = Math.round(latencyMs);
    }
    m.rpmTimestamps = m.rpmTimestamps.filter((ts) => ts > now - 60_000);
    m.rpmTimestamps.push(now);

    const promptTok = Math.max(0, Number(usageMetadata?.promptTokenCount || 0));
    const outTok = Math.max(0, Number(usageMetadata?.candidatesTokenCount || 0));
    const totalTok = Math.max(promptTok + outTok, Number(usageMetadata?.totalTokenCount || 0));
    m.promptTokensToday += promptTok;
    m.outputTokensToday += outTok;
    m.totalTokensToday += totalTok;

    const cat = this.ensureCategory(category);
    cat.requests += 1;
    cat.totalTokens += totalTok;
  }

  record429(model: string, category = 'autre', now = Date.now()) {
    this.ensureCurrentDay(now);
    const m = this.ensureModel(model);
    m.errors429Today += 1;
    m.lastUsedAt = now;
    const cat = this.ensureCategory(category);
    cat.requests += 1;
  }

  updateLimits(model: string, dailyLimit?: number, rpmLimit?: number): TrackedModelState {
    const m = this.ensureModel(model);
    if (typeof dailyLimit === 'number' && Number.isFinite(dailyLimit) && dailyLimit >= 1 && dailyLimit <= 100000) {
      m.dailyLimit = Math.round(dailyLimit);
    }
    if (typeof rpmLimit === 'number' && Number.isFinite(rpmLimit) && rpmLimit >= 1 && rpmLimit <= 1000) {
      m.rpmLimit = Math.round(rpmLimit);
    }
    return m;
  }

  resetToday(now = Date.now()) {
    this.dayUtc = this.getUtcDay(now);
    for (const m of this.models.values()) {
      m.requestsToday = 0;
      m.cacheHitsToday = 0;
      m.errors429Today = 0;
      m.promptTokensToday = 0;
      m.outputTokensToday = 0;
      m.totalTokensToday = 0;
      m.rpmTimestamps = [];
      m.lastLatencyMs = null;
    }
    this.byCategory = {};
  }

  getSnapshot(
    modelCooldowns: Map<string, number>,
    activeModelOverride: string | null,
    cacheEntriesCount: number,
    now = Date.now()
  ): QuotaSnapshot {
    this.ensureCurrentDay(now);

    const models: QuotaModelSnapshot[] = [];
    let totalRequestsToday = 0;
    let totalDailyCapacity = 0;
    let totalCacheHitsToday = 0;
    let totalTokensToday = 0;

    for (const state of this.models.values()) {
      state.rpmTimestamps = state.rpmTimestamps.filter((ts) => ts > now - 60_000);
      const cooldownExpiry = modelCooldowns.get(state.model) || null;
      const cooldownRemainingSeconds =
        cooldownExpiry && cooldownExpiry > now ? Math.ceil((cooldownExpiry - now) / 1000) : 0;

      const remainingToday = Math.max(0, state.dailyLimit - state.requestsToday);
      const usagePercent =
        state.dailyLimit > 0 ? Math.min(100, Math.round((state.requestsToday / state.dailyLimit) * 1000) / 10) : 0;
      const totalHandled = state.requestsToday + state.cacheHitsToday;
      const cacheSavePercent =
        totalHandled > 0 ? Math.round((state.cacheHitsToday / totalHandled) * 1000) / 10 : 0;

      totalRequestsToday += state.requestsToday;
      totalDailyCapacity += state.dailyLimit;
      totalCacheHitsToday += state.cacheHitsToday;
      totalTokensToday += state.totalTokensToday;

      models.push({
        model: state.model,
        label: state.label,
        dailyLimit: state.dailyLimit,
        requestsToday: state.requestsToday,
        remainingToday,
        usagePercent,
        rpmLimit: state.rpmLimit,
        rpmCurrent: state.rpmTimestamps.length,
        cacheHitsToday: state.cacheHitsToday,
        cacheSavePercent,
        errors429Today: state.errors429Today,
        promptTokensToday: state.promptTokensToday,
        outputTokensToday: state.outputTokensToday,
        totalTokensToday: state.totalTokensToday,
        cooldownRemainingSeconds,
        cooldownUntil: cooldownRemainingSeconds > 0 ? cooldownExpiry : null,
        lastUsedAt: state.lastUsedAt,
        lastLatencyMs: state.lastLatencyMs
      });
    }

    const totalHandledGlobal = totalRequestsToday + totalCacheHitsToday;
    return {
      dayUtc: this.dayUtc,
      activeModelOverride,
      cacheEntriesCount,
      totalRequestsToday,
      totalDailyCapacity,
      totalRemainingToday: Math.max(0, totalDailyCapacity - totalRequestsToday),
      totalCacheHitsToday,
      cacheSavingsPercent:
        totalHandledGlobal > 0 ? Math.round((totalCacheHitsToday / totalHandledGlobal) * 1000) / 10 : 0,
      totalTokensToday,
      models,
      byCategory: Object.fromEntries(
        Object.entries(this.byCategory).map(([k, v]) => [k, { ...v }])
      ),
      updatedAt: now
    };
  }
}
