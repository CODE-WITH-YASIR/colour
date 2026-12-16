import { NextResponse } from "next/server";
import { KNOWLEDGE_BASE_VERSION } from "@/lib/knowledge/industries";
import { getMaskedAiConfigStatus } from "@/lib/storage/ai-secrets";

export async function GET() {
  const aiStatus = await getMaskedAiConfigStatus();

  return NextResponse.json({
    status: "ok",
    product: "CHROMA INTELLIGENCE",
    knowledgeBaseVersion: KNOWLEDGE_BASE_VERSION,
    reasoningMode: aiStatus.configured ? "multimodal-llm-ready" : "deterministic-hybrid",
    aiConfigured: aiStatus.configured,
    aiProvider: aiStatus.provider,
  });
}
