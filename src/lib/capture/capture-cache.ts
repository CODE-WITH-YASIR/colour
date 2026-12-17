import crypto from "node:crypto";
import type { WebsiteAnalysisResult } from "@/types/chroma";

interface CacheEntry {
  key: string;
  storedAtMs: number;
  expiresAtMs: number;
  result: WebsiteAnalysisResult;
}

const DEFAULT_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 160;

export class CaptureResultCache {
  private readonly store = new Map<string, CacheEntry>();
  private readonly inFlight = new Map<string, Promise<WebsiteAnalysisResult>>();

  public static buildKey(normalizedUrl: string, polarity: string): string {
    return crypto
      .createHash("sha256")
      .update(`${normalizedUrl.trim().toLowerCase()}|${polarity}`)
      .digest("hex");
  }

  public get(key: string): WebsiteAnalysisResult | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAtMs) {
      this.store.delete(key);
      return null;
    }
    // LRU touch
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.result;
  }

  public set(key: string, result: WebsiteAnalysisResult, ttlMs = DEFAULT_TTL_MS): void {
    // Only cache genuinely usable, unblocked captures (never cache temporary failures)
    if (
      result.extraction.status === "blocked" ||
      result.extraction.status === "auth_required" ||
      result.extraction.status === "timeout" ||
      result.extraction.status === "error" ||
      !result.recolorPreview.available
    ) {
      return;
    }

    if (this.store.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }

    const now = Date.now();
    this.store.set(key, {
      key,
      storedAtMs: now,
      expiresAtMs: now + ttlMs,
      result,
    });
  }

  public getInFlight(key: string): Promise<WebsiteAnalysisResult> | undefined {
    return this.inFlight.get(key);
  }

  public trackInFlight(key: string, promise: Promise<WebsiteAnalysisResult>): void {
    this.inFlight.set(key, promise);
    promise
      .finally(() => {
        this.inFlight.delete(key);
      })
      .catch(() => undefined);
  }

  public clear(): void {
    this.store.clear();
    this.inFlight.clear();
  }

  public stats(): { size: number; inFlight: number } {
    return { size: this.store.size, inFlight: this.inFlight.size };
  }
}

export const captureCache = new CaptureResultCache();
