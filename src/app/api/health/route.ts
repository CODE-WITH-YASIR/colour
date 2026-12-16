import { NextResponse } from "next/server";
import { KNOWLEDGE_BASE_VERSION } from "@/lib/knowledge/industries";

export async function GET() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasOpenAi = Boolean(process.env.OPENAI_API_KEY);

  return NextResponse.json({
    status: "ok",
    product: "CHROMA INTELLIGENCE",
    knowledgeBaseVersion: KNOWLEDGE_BASE_VERSION,
    reasoningMode: hasGemini || hasOpenAi ? "multimodal-llm-ready" : "deterministic-hybrid",
  });
}
