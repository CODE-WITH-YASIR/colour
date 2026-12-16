import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runUniversalAnalysisPipeline } from "@/lib/orchestrator";
import type { UniversalInputRequest } from "@/lib/universal/universal-intake";

export const maxDuration = 60;

const JsonAnalyzeSchema = z.object({
  url: z.string().max(1024).optional(),
  githubUrl: z.string().max(1024).optional(),
  polarity: z.enum(["auto", "light", "dark"]).optional(),
  stream: z.boolean().optional(),
});

const MAX_TOTAL_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB request cap

async function parseIncomingRequest(req: NextRequest): Promise<{
  universal: UniversalInputRequest;
  polarity?: "auto" | "light" | "dark";
  wantsStream: boolean;
}> {
  const contentType = req.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const websiteUrl = String(formData.get("websiteUrl") ?? formData.get("url") ?? "").trim() || undefined;
    const githubUrl = String(formData.get("githubUrl") ?? "").trim() || undefined;
    const polarityRaw = String(formData.get("polarity") ?? "").trim();
    const polarity =
      polarityRaw === "light" || polarityRaw === "dark" || polarityRaw === "auto"
        ? polarityRaw
        : undefined;
    const wantsStream =
      String(formData.get("stream") ?? "") === "true" ||
      Boolean(req.headers.get("accept")?.includes("text/event-stream"));

    const files: Array<{ name: string; buffer: Buffer }> = [];
    let totalBytes = 0;
    for (const entry of formData.getAll("files")) {
      if (entry instanceof File && entry.size > 0) {
        totalBytes += entry.size;
        if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
          throw new Error("Total uploaded files exceed 20 MB limit.");
        }
        const ab = await entry.arrayBuffer();
        files.push({ name: entry.name, buffer: Buffer.from(ab) });
      }
    }

    if (!websiteUrl && !githubUrl && files.length === 0) {
      throw new Error("Provide a website URL, public GitHub URL, or at least one file.");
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
  const websiteUrl = parsed.data.url?.trim() || undefined;
  const githubUrl = parsed.data.githubUrl?.trim() || undefined;
  if (!websiteUrl && !githubUrl) {
    throw new Error("Website URL or GitHub repository URL is required.");
  }

  return {
    universal: { websiteUrl, githubUrl },
    polarity: parsed.data.polarity,
    wantsStream:
      parsed.data.stream === true ||
      Boolean(req.headers.get("accept")?.includes("text/event-stream")),
  };
}

export async function POST(req: NextRequest) {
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
      });
      return NextResponse.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Analysis failed";
      return NextResponse.json({ error: message }, { status: 500 });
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
          { polarity: incoming.polarity },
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
