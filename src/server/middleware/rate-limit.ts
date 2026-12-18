import type { NextFunction, Request, RequestHandler, Response } from "express";

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export interface RateLimitStore {
  consume(key: string, limit: number, windowMs: number, nowMs: number): RateLimitDecision;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const DEFAULT_MAX_ENTRIES = 10_000;

export class InMemoryRateLimitStore implements RateLimitStore {
  readonly #entries = new Map<string, RateLimitEntry>();
  readonly #maxEntries: number;

  constructor(maxEntries = DEFAULT_MAX_ENTRIES) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new RangeError("maxEntries must be a positive integer");
    }
    this.#maxEntries = maxEntries;
  }

  consume(key: string, limit: number, windowMs: number, nowMs: number): RateLimitDecision {
    const existing = this.#entries.get(key);
    if (!existing && this.#entries.size >= this.#maxEntries) {
      this.#evict(nowMs);
    }

    const entry =
      !existing || existing.resetAt <= nowMs ? { count: 0, resetAt: nowMs + windowMs } : existing;

    entry.count += 1;
    this.#entries.set(key, entry);

    return {
      allowed: entry.count <= limit,
      remaining: Math.max(0, limit - entry.count),
      resetAt: entry.resetAt,
    };
  }

  #evict(nowMs: number): void {
    for (const [key, entry] of this.#entries) {
      if (entry.resetAt <= nowMs) {
        this.#entries.delete(key);
      }
    }
    while (this.#entries.size >= this.#maxEntries) {
      const oldestKey = this.#entries.keys().next().value;
      if (oldestKey === undefined) {
        return;
      }
      this.#entries.delete(oldestKey);
    }
  }
}

export interface RateLimitOptions {
  store: RateLimitStore;
  limit: number;
  windowMs: number;
  key: (request: Request) => string;
  scope: string;
  message: string;
}

export function createRateLimit(options: RateLimitOptions): RequestHandler {
  return (request: Request, response: Response, next: NextFunction) => {
    const nowMs = Date.now();
    const decision = options.store.consume(
      `${options.scope}:${options.key(request)}`,
      options.limit,
      options.windowMs,
      nowMs,
    );

    response.setHeader("RateLimit-Limit", options.limit);
    response.setHeader("RateLimit-Remaining", decision.remaining);
    response.setHeader("RateLimit-Reset", Math.ceil(decision.resetAt / 1000));

    if (!decision.allowed) {
      response.setHeader("Retry-After", Math.max(1, Math.ceil((decision.resetAt - nowMs) / 1000)));
      response.status(429).json({
        success: false,
        error: {
          code: "RATE_LIMITED",
          message: options.message,
          retryable: true,
        },
      });
      return;
    }

    next();
  };
}
