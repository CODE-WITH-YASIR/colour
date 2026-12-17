import crypto from "node:crypto";
import type { CaptureLifecycleState, CaptureTelemetry, WebsiteAnalysisResult } from "@/types/chroma";

export interface CaptureJobRecord {
  id: string;
  targetUrl: string;
  hostname: string;
  clientKey: string;
  idempotencyKey?: string;
  lifecycleState: CaptureLifecycleState;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  retryCount: number;
  maxRetries: number;
  leaseExpiresAtMs: number;
  error?: string;
  result?: WebsiteAnalysisResult;
  telemetry?: CaptureTelemetry;
}

export interface ObservabilityMetrics {
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  blankPreviewCount: number;
  reconstructedPreviewCount: number;
  activeWorkers: number;
  queuedJobs: number;
  deadLetterCount: number;
  cacheHitCount: number;
  latencyMs: { p50: number; p95: number; p99: number };
  alerts: string[];
}

interface QueueConfig {
  maxConcurrentCaptures: number;
  maxPerDomain: number;
  maxQueueDepth: number;
  maxPerUserPerMinute: number;
  leaseTimeoutMs: number;
}

const DEFAULT_CONFIG: QueueConfig = {
  maxConcurrentCaptures: 4,
  maxPerDomain: 2,
  maxQueueDepth: 50,
  maxPerUserPerMinute: 30,
  leaseTimeoutMs: 45_000,
};

function computePercentile(sorted: number[], pct: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

/**
 * Bounded asynchronous capture job queue enforcing per-domain concurrency,
 * per-user token-bucket rate limits, backpressure, cancellation, and p50/p95/p99 metrics.
 */
export class BoundedCaptureJobManager {
  private readonly cfg: QueueConfig;
  private readonly jobs = new Map<string, CaptureJobRecord>();
  private readonly idempotencyIndex = new Map<string, string>();
  private readonly controllers = new Map<string, AbortController>();
  private readonly domainActive = new Map<string, number>();
  private readonly userWindows = new Map<string, { count: number; resetAtMs: number }>();
  private readonly deadLetters: Array<{ jobId: string; targetUrl: string; reason: string; at: string }> = [];
  private readonly waitQueue: Array<() => void> = [];

  private activeWorkers = 0;
  private totalJobs = 0;
  private completedJobs = 0;
  private failedJobs = 0;
  private cancelledJobs = 0;
  private blankPreviewCount = 0;
  private reconstructedPreviewCount = 0;
  private cacheHitCount = 0;
  private readonly latencySamples: number[] = [];

  constructor(config: Partial<QueueConfig> = {}) {
    this.cfg = { ...DEFAULT_CONFIG, ...config };
  }

  public checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSec?: number } {
    const now = Date.now();
    const bucket = this.userWindows.get(clientKey);
    if (!bucket || now >= bucket.resetAtMs) {
      this.userWindows.set(clientKey, { count: 1, resetAtMs: now + 60_000 });
      return { allowed: true };
    }
    if (bucket.count >= this.cfg.maxPerUserPerMinute) {
      return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAtMs - now) / 1000) };
    }
    bucket.count += 1;
    return { allowed: true };
  }

  public createOrReuseJob(params: {
    targetUrl: string;
    hostname: string;
    clientKey: string;
    idempotencyKey?: string;
  }): CaptureJobRecord {
    if (params.idempotencyKey) {
      const existingId = this.idempotencyIndex.get(params.idempotencyKey);
      const existing = existingId ? this.jobs.get(existingId) : undefined;
      if (existing && existing.lifecycleState !== "CANCELLED" && existing.lifecycleState !== "FAILED") {
        return existing;
      }
    }

    if (this.waitQueue.length >= this.cfg.maxQueueDepth) {
      throw new Error("Capture queue at capacity — backpressure active. Retry shortly.");
    }

    const id = `job-${crypto.randomUUID().slice(0, 12)}`;
    const record: CaptureJobRecord = {
      id,
      targetUrl: params.targetUrl,
      hostname: params.hostname,
      clientKey: params.clientKey,
      idempotencyKey: params.idempotencyKey,
      lifecycleState: "QUEUED",
      createdAt: new Date().toISOString(),
      retryCount: 0,
      maxRetries: 1,
      leaseExpiresAtMs: Date.now() + this.cfg.leaseTimeoutMs,
    };

    if (this.jobs.size > 400) {
      const oldest = this.jobs.keys().next().value;
      if (oldest) this.jobs.delete(oldest);
    }
    this.jobs.set(id, record);
    if (params.idempotencyKey) this.idempotencyIndex.set(params.idempotencyKey, id);
    this.totalJobs += 1;
    return record;
  }

  public getJob(jobId: string): CaptureJobRecord | null {
    return this.jobs.get(jobId) ?? null;
  }

  public cancelJob(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job || job.lifecycleState === "READY" || job.lifecycleState === "FAILED") {
      return false;
    }
    job.lifecycleState = "CANCELLED";
    job.completedAt = new Date().toISOString();
    this.cancelledJobs += 1;
    this.controllers.get(jobId)?.abort(new Error("Capture cancelled by user"));
    return true;
  }

  private canAcquireDomainSlot(hostname: string): boolean {
    return (this.domainActive.get(hostname) ?? 0) < this.cfg.maxPerDomain;
  }

  private async acquireSlot(hostname: string, signal?: AbortSignal): Promise<void> {
    if (this.activeWorkers < this.cfg.maxConcurrentCaptures && this.canAcquireDomainSlot(hostname)) {
      this.activeWorkers += 1;
      this.domainActive.set(hostname, (this.domainActive.get(hostname) ?? 0) + 1);
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        const idx = this.waitQueue.indexOf(tryWake);
        if (idx >= 0) this.waitQueue.splice(idx, 1);
        reject(new Error("Capture cancelled while queued"));
      };
      const tryWake = () => {
        if (signal?.aborted) {
          onAbort();
          return;
        }
        if (this.activeWorkers < this.cfg.maxConcurrentCaptures && this.canAcquireDomainSlot(hostname)) {
          signal?.removeEventListener("abort", onAbort);
          this.activeWorkers += 1;
          this.domainActive.set(hostname, (this.domainActive.get(hostname) ?? 0) + 1);
          resolve();
        } else {
          this.waitQueue.push(tryWake);
        }
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      this.waitQueue.push(tryWake);
    });
  }

  private releaseSlot(hostname: string): void {
    this.activeWorkers = Math.max(0, this.activeWorkers - 1);
    const cur = this.domainActive.get(hostname) ?? 1;
    if (cur <= 1) this.domainActive.delete(hostname);
    else this.domainActive.set(hostname, cur - 1);

    const next = this.waitQueue.shift();
    if (next) next();
  }

  public async executeWithLease<T extends { result: WebsiteAnalysisResult }>(
    job: CaptureJobRecord,
    runner: (signal: AbortSignal, queueDelayMs: number) => Promise<T>
  ): Promise<T> {
    const controller = new AbortController();
    this.controllers.set(job.id, controller);
    const enqueuedMs = Date.now();

    await this.acquireSlot(job.hostname, controller.signal);
    const queueDelayMs = Date.now() - enqueuedMs;
    const leaseTimer = setTimeout(() => controller.abort(new Error("Job lease timeout")), this.cfg.leaseTimeoutMs);

    try {
      job.lifecycleState = "CAPTURING";
      job.startedAt = new Date().toISOString();

      const out = await runner(controller.signal, queueDelayMs);
      const totalMs = Date.now() - enqueuedMs;
      this.latencySamples.push(totalMs);
      if (this.latencySamples.length > 500) this.latencySamples.shift();

      if (out.result.capture?.cacheHit) this.cacheHitCount += 1;
      if (!out.result.recolorPreview.available) this.blankPreviewCount += 1;
      if (out.result.recolorPreview.reconstructed) this.reconstructedPreviewCount += 1;

      job.result = out.result;
      job.telemetry = out.result.capture;
      job.lifecycleState = out.result.recolorPreview.available ? "READY" : "FAILED";
      job.completedAt = new Date().toISOString();
      if (job.lifecycleState === "READY") this.completedJobs += 1;
      else this.failedJobs += 1;

      return out;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Job execution failed";
      job.error = msg;
      job.lifecycleState = controller.signal.aborted && /cancel/i.test(msg) ? "CANCELLED" : "FAILED";
      job.completedAt = new Date().toISOString();
      if (job.lifecycleState === "FAILED") {
        this.failedJobs += 1;
        this.deadLetters.push({
          jobId: job.id,
          targetUrl: job.targetUrl,
          reason: msg,
          at: new Date().toISOString(),
        });
        if (this.deadLetters.length > 100) this.deadLetters.shift();
      }
      throw err;
    } finally {
      clearTimeout(leaseTimer);
      this.controllers.delete(job.id);
      this.releaseSlot(job.hostname);
    }
  }

  public getMetrics(): ObservabilityMetrics {
    const sorted = [...this.latencySamples].sort((a, b) => a - b);
    const alerts: string[] = [];

    if (this.waitQueue.length > Math.floor(this.cfg.maxQueueDepth * 0.7)) {
      alerts.push(`Queue backlog elevated (${this.waitQueue.length}/${this.cfg.maxQueueDepth})`);
    }
    if (this.totalJobs >= 10 && this.blankPreviewCount / this.totalJobs > 0.25) {
      alerts.push("Elevated unavailable/blank preview ratio (>25%)");
    }
    if (this.totalJobs >= 10 && this.failedJobs / this.totalJobs > 0.2) {
      alerts.push("High capture failure rate (>20%)");
    }

    return {
      totalJobs: this.totalJobs,
      completedJobs: this.completedJobs,
      failedJobs: this.failedJobs,
      cancelledJobs: this.cancelledJobs,
      blankPreviewCount: this.blankPreviewCount,
      reconstructedPreviewCount: this.reconstructedPreviewCount,
      activeWorkers: this.activeWorkers,
      queuedJobs: this.waitQueue.length,
      deadLetterCount: this.deadLetters.length,
      cacheHitCount: this.cacheHitCount,
      latencyMs: {
        p50: computePercentile(sorted, 50),
        p95: computePercentile(sorted, 95),
        p99: computePercentile(sorted, 99),
      },
      alerts,
    };
  }
}

export const captureJobManager = new BoundedCaptureJobManager();
