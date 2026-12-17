import { NextResponse } from "next/server";
import { getBrowserProviderHealth } from "@/lib/capture/browser-providers";
import { captureCache } from "@/lib/capture/capture-cache";
import { captureJobManager } from "@/lib/capture/job-queue";

export async function GET() {
  const metrics = captureJobManager.getMetrics();
  const cache = captureCache.stats();
  const browserProviders = getBrowserProviderHealth();

  return NextResponse.json({
    status: "ok",
    metrics,
    cache,
    browserProviders,
  });
}
