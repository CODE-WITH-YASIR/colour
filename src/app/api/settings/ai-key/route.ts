import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getMaskedAiConfigStatus,
  removeUserAiKey,
  saveUserAiKey,
} from "@/lib/storage/ai-secrets";

const SaveKeySchema = z.object({
  provider: z.enum(["gemini", "openai"]),
  apiKey: z.string().min(8, "API key is too short").max(300),
  model: z.string().max(100).optional(),
  baseUrl: z.string().max(240).optional(),
});

export async function GET() {
  const status = await getMaskedAiConfigStatus();
  return NextResponse.json(status);
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = SaveKeySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid API key configuration" },
      { status: 400 }
    );
  }

  // Validate key format & optionally probe provider without failing hard if offline
  let testWarning: string | undefined;
  try {
    if (parsed.data.provider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(parsed.data.apiKey)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        testWarning = `Provider returned HTTP ${res.status}; key saved, but runtime will automatically fall back to the Deterministic Engine if rejected.`;
      }
    } else if (parsed.data.provider === "openai") {
      const base = parsed.data.baseUrl || "https://api.openai.com/v1";
      const res = await fetch(`${base}/models`, {
        headers: { Authorization: `Bearer ${parsed.data.apiKey}` },
        signal: AbortSignal.timeout(5000),
      });
      if (res.status === 401 || res.status === 403) {
        testWarning = `Provider returned HTTP ${res.status}; key saved, but runtime will automatically fall back to the Deterministic Engine if rejected.`;
      }
    }
  } catch {
    testWarning = "Could not reach provider during live probe; saved securely server-side with automatic fallback enabled.";
  }

  await saveUserAiKey(parsed.data);
  const status = await getMaskedAiConfigStatus();
  return NextResponse.json({ ...status, testWarning });
}

export async function DELETE() {
  await removeUserAiKey();
  const status = await getMaskedAiConfigStatus();
  return NextResponse.json(status);
}
