import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runWebsiteAnalysisPipeline } from "@/lib/orchestrator";

export const maxDuration = 60;

const AnalyzeRequestSchema = z.object({
  url: z.string().min(1, "URL is required").max(1024),
  polarity: z.enum(["auto", "light", "dark"]).optional(),
  stream: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 }
    );
  }

  const wantsStream =
    parsed.data.stream === true ||
    req.headers.get("accept")?.includes("text/event-stream");

  if (!wantsStream) {
    try {
      const result = await runWebsiteAnalysisPipeline(parsed.data.url, {
        polarity: parsed.data.polarity,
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
        const result = await runWebsiteAnalysisPipeline(
          parsed.data.url,
          { polarity: parsed.data.polarity },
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
