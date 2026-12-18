import { describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";
import {
  createRateLimit,
  InMemoryRateLimitStore,
  type RateLimitDecision,
  type RateLimitStore,
} from "./rate-limit.js";

function createResponse() {
  const headers = new Map<string, unknown>();
  const state: { statusCode: number; body: unknown } = { statusCode: 200, body: undefined };
  const response = {
    headersSent: false,
    setHeader: vi.fn((name: string, value: unknown) => {
      headers.set(name, value);
      return response;
    }),
    status: vi.fn((code: number) => {
      state.statusCode = code;
      return response;
    }),
    json: vi.fn((body: unknown) => {
      state.body = body;
      response.headersSent = true;
      return response;
    }),
  };

  return { response, state, headers };
}

describe("InMemoryRateLimitStore", () => {
  it("allows requests up to the limit and blocks the rest of the window", () => {
    const store = new InMemoryRateLimitStore();

    expect(store.consume("key", 2, 1000, 100)).toEqual({
      allowed: true,
      remaining: 1,
      resetAt: 1100,
    });
    expect(store.consume("key", 2, 1000, 200)).toEqual({
      allowed: true,
      remaining: 0,
      resetAt: 1100,
    });
    expect(store.consume("key", 2, 1000, 300)).toEqual({
      allowed: false,
      remaining: 0,
      resetAt: 1100,
    });
  });

  it("tracks keys independently and resets once the window expires", () => {
    const store = new InMemoryRateLimitStore();
    store.consume("first", 1, 1000, 100);
    store.consume("second", 1, 1000, 100);

    expect(store.consume("first", 1, 1000, 500).allowed).toBe(false);
    expect(store.consume("first", 1, 1000, 1100)).toEqual({
      allowed: true,
      remaining: 0,
      resetAt: 2100,
    });
  });

  it("prunes expired keys before evicting active entries at capacity", () => {
    const store = new InMemoryRateLimitStore(2);
    store.consume("expired", 1, 1000, 0);
    store.consume("active", 1, 5000, 500);

    expect(store.consume("new", 1, 1000, 1000)).toEqual({
      allowed: true,
      remaining: 0,
      resetAt: 2000,
    });
    expect(store.consume("active", 1, 5000, 1000).allowed).toBe(false);
  });

  it("bounds tracked keys by evicting the oldest entry when full", () => {
    const store = new InMemoryRateLimitStore(2);
    store.consume("first", 1, 1000, 100);
    store.consume("second", 1, 1000, 100);

    expect(store.consume("third", 1, 1000, 100).allowed).toBe(true);
    expect(store.consume("first", 1, 1000, 100).allowed).toBe(true);
    expect(store.consume("second", 1, 1000, 100).allowed).toBe(true);
  });

  it("rejects invalid capacity values", () => {
    expect(() => new InMemoryRateLimitStore(0)).toThrow(RangeError);
    expect(() => new InMemoryRateLimitStore(1.5)).toThrow(RangeError);
  });
});

describe("createRateLimit middleware", () => {
  it("sets rate-limit headers and calls next while under the limit", () => {
    const { response, headers } = createResponse();
    const next = vi.fn<NextFunction>();
    const key = vi.fn().mockReturnValue("127.0.0.1");
    const handler = createRateLimit({
      store: new InMemoryRateLimitStore(),
      scope: "general",
      limit: 2,
      windowMs: 60_000,
      key,
      message: "Slow down.",
    });

    handler({ ip: "127.0.0.1" } as Request, response as unknown as Response, next);

    expect(key).toHaveBeenCalledWith({ ip: "127.0.0.1" });
    expect(next).toHaveBeenCalledTimes(1);
    expect(response.status).not.toHaveBeenCalled();
    expect(headers.get("RateLimit-Limit")).toBe(2);
    expect(headers.get("RateLimit-Remaining")).toBe(1);
    expect(headers.get("RateLimit-Reset")).toEqual(expect.any(Number));
    expect(headers.has("Retry-After")).toBe(false);
  });

  it("returns a structured 429 response once the limit is exceeded", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    const { response, state, headers } = createResponse();
    const next = vi.fn<NextFunction>();
    const handler = createRateLimit({
      store: new InMemoryRateLimitStore(),
      scope: "attempt",
      limit: 1,
      windowMs: 60_000,
      key: () => "127.0.0.1",
      message: "Too many attempts.",
    });
    const request = { ip: "127.0.0.1" } as Request;

    handler(request, response as unknown as Response, next);
    handler(request, response as unknown as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(response.status).toHaveBeenCalledWith(429);
    expect(headers.get("RateLimit-Remaining")).toBe(0);
    expect(headers.get("Retry-After")).toBe(60);
    expect(state.body).toEqual({
      success: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many attempts.",
        retryable: true,
      },
    });
    now.mockRestore();
  });

  it("uses the scoped decision returned by an injected store", () => {
    const { response, state } = createResponse();
    const next = vi.fn<NextFunction>();
    const consume = vi.fn<RateLimitStore["consume"]>((): RateLimitDecision => ({
      allowed: false,
      remaining: 0,
      resetAt: 2_000,
    }));
    const store: RateLimitStore = { consume };
    const handler = createRateLimit({
      store,
      scope: "email-ip",
      limit: 5,
      windowMs: 1000,
      key: () => "client",
      message: "Limit reached.",
    });
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);

    handler({ ip: "client" } as Request, response as unknown as Response, next);

    expect(consume).toHaveBeenCalledWith("email-ip:client", 5, 1000, 1_000);
    expect(next).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(429);
    expect(state.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
    now.mockRestore();
  });
});
