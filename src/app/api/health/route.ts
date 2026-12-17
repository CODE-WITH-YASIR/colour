import { NextResponse } from "next/server";
import { KNOWLEDGE_BASE_VERSION } from "@/lib/knowledge/industries";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    product: "CHROMA INTELLIGENCE",
    knowledgeBaseVersion: KNOWLEDGE_BASE_VERSION,
  });
}
