import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { regenerateDirectionsForAnalysis } from "@/lib/orchestrator";
import type { SemanticRoleKey, WebsiteAnalysisResult } from "@/types/chroma";

const RegenAllSchema = z.object({
  analysis: z.any(),
  regenerationSeed: z.number().int().min(1).max(10000),
  lockedRoles: z.record(z.string()).optional(),
  preferredPolarity: z.enum(["auto", "light", "dark"]).optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = RegenAllSchema.safeParse(body);
  if (!parsed.success || !parsed.data.analysis) {
    return NextResponse.json({ error: "Invalid regeneration payload" }, { status: 400 });
  }

  const result = await regenerateDirectionsForAnalysis({
    analysis: parsed.data.analysis as WebsiteAnalysisResult,
    regenerationSeed: parsed.data.regenerationSeed,
    lockedRoles: parsed.data.lockedRoles as Partial<Record<SemanticRoleKey, string>> | undefined,
    preferredPolarity: parsed.data.preferredPolarity,
  });

  return NextResponse.json(result);
}
