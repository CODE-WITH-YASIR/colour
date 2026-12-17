import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { captureJobManager } from "@/lib/capture/job-queue";
import { runUniversalAnalysisPipeline } from "@/lib/orchestrator";
import {
  detectFileInputKind,
  detectUrlInputKind,
} from "@/lib/universal/input-detector";
import type { UniversalInputRequest } from "@/lib/universal/universal-intake";

export const maxDuration = 60;

const JsonAnalyzeSchema = z.object({
  url: z.string().max(1024).optional(),
  githubUrl: z.string().max(1024).optional(),
  polarity: z.enum(["auto", "light", "dark"]).optional(),
  stream: z.boolean().optional(),
  bypassCache: z.boolean().optional(),
  idempotencyKey: z.string().max(120).optional(),
});

const MAX_TOTAL_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB request cap

function resolveUnifiedUrlInputs(rawPrimaryUrl?: string, rawGithubUrl?: string): {
  websiteUrl?: string;
  githubUrl?: string;
} {
  let websiteUrl: string | undefined;
  let githubUrl: string | undefined;

  if (rawGithubUrl && rawGithubUrl.trim()) {
    const det = detectUrlInputKind(rawGithubUrl);
    if (!det.valid) {
      throw new Error(det.reason ?? "Invalid GitHub URL.");
    }
    if (det.kind === "github") githubUrl = det.normalizedUrl;
    else websiteUrl = det.normalizedUrl;
  }

  if (rawPrimaryUrl && rawPrimaryUrl.trim()) {
    // Allow internal fixture IDs for automated tests/backwards compat, otherwise validate automatically
    if (/^[a-z0-9-]+$/i.test(rawPrimaryUrl.trim()) && !rawPrimaryUrl.includes(".")) {
      websiteUrl = rawPrimaryUrl.trim();
    } else {
      const det = detectUrlInputKind(rawPrimaryUrl);
      if (!det.valid) {
        throw new Error(det.reason ?? "Invalid URL.");
      }
      if (det.kind === "github") {
        githubUrl = det.normalizedUrl;
      } else if (det.kind === "website") {
        websiteUrl = det.normalizedUrl;
      }
    }
  }

  return { websiteUrl, githubUrl };
}

async function parseIncomingRequest(req: NextRequest): Promise<{
  universal: UniversalInputRequest;
  polarity?: "auto" | "light" | "dark";
  wantsStream: boolean;
  bypassCache?: boolean;
  idempotencyKey?: string;
}> {
  const contentType = req.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const rawUrl = String(formData.get("websiteUrl") ?? formData.get("url") ?? "").trim() || undefined;
    const rawGithub = String(formData.get("githubUrl") ?? "").trim() || undefined;
    const polarityRaw = String(formData.get("polarity") ?? "").trim();
    const polarity =
      polarityRaw === "light" || polarityRaw === "dark" || polarityRaw === "auto"
        ? polarityRaw
        : undefined;
    const wantsStream =
      String(formData.get("stream") ?? "") === "true" ||
      Boolean(req.headers.get("accept")?.includes("text/event-stream"));

    const { websiteUrl, githubUrl } = resolveUnifiedUrlInputs(rawUrl, rawGithub);

    const files: Array<{ name: string; buffer: Buffer }> = [];
    const unsupportedReasons: string[] = [];
    let supportedCount = 0;
    let totalBytes = 0;

    for (const entry of formData.getAll("files")) {
      if (entry instanceof File) {
        const det = detectFileInputKind(entry.name, entry.size);
        if (entry.size <= 0) {
          unsupportedReasons.push(det.reason ?? `"${entry.name}" is empty.`);
          continue;
        }
        totalBytes += entry.size;
        if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
          throw new Error("Total uploaded files exceed 20 MB limit.");
        }
        if (det.supported) supportedCount += 1;
        else if (det.reason) unsupportedReasons.push(det.reason);

        const ab = await entry.arrayBuffer();
        files.push({ name: entry.name, buffer: Buffer.from(ab) });
      }
    }

    if (!websiteUrl && !githubUrl && supportedCount === 0) {
      throw new Error(
        unsupportedReasons[0] ??
          "Provide a valid website URL, public GitHub URL, or at least one supported file."
      );
    }

    return {
      universal: { websiteUrl, githubUrl, files },
      polarity,
      wantsStream,
    };
  }

  const body = await req.json();
  const parsed = JsonAnalyzeSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid request");
  }

  const { websiteUrl, githubUrl } = resolveUnifiedUrlInputs(parsed.data.url, parsed.data.githubUrl);
  if (!websiteUrl && !githubUrl) {
    throw new Error("Provide a valid website URL, public GitHub URL, or supported file.");
  }

  return {
    universal: { websiteUrl, githubUrl },
    polarity: parsed.data.polarity,
    wantsStream:
      parsed.data.stream === true ||
      Boolean(req.headers.get("accept")?.includes("text/event-stream")),
    bypassCache: parsed.data.bypassCache,
    idempotencyKey: parsed.data.idempotencyKey,
  };
}

export async function POST(req: NextRequest) {
  const clientKey = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local-client";
  const rate = captureJobManager.checkRateLimit(clientKey);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for capture requests. Please retry shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec ?? 15) } }
    );
  }

  let incoming: Awaited<ReturnType<typeof parseIncomingRequest>>;
  try {
    incoming = await parseIncomingRequest(req);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!incoming.wantsStream) {
    try {
      const result = await runUniversalAnalysisPipeline(incoming.universal, {
        polarity: incoming.polarity,
        clientKey,
        idempotencyKey: incoming.idempotencyKey,
        bypassCache: incoming.bypassCache,
      });
      return NextResponse.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Analysis failed";
      const status = /backpressure|capacity/i.test(message) ? 503 : 500;
      return NextResponse.json({ error: message }, { status });
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, payload: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`)
        );
      };

      try {
        const result = await runUniversalAnalysisPipeline(
          incoming.universal,
          {
            polarity: incoming.polarity,
            clientKey,
            idempotencyKey: incoming.idempotencyKey,
            bypassCache: incoming.bypassCache,
          },
          (progress) => {
            sendEvent("progress", progress);
          }
        );
        sendEvent("result", result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Analysis failed";
        sendEvent("error", { error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
