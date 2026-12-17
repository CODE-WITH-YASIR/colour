import { NextRequest, NextResponse } from "next/server";
import { captureJobManager } from "@/lib/capture/job-queue";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const job = captureJobManager.getJob(id);
  if (!job) {
    return NextResponse.json({ error: "Capture job not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: job.id,
    targetUrl: job.targetUrl,
    lifecycleState: job.lifecycleState,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    retryCount: job.retryCount,
    error: job.error,
    telemetry: job.telemetry,
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const cancelled = captureJobManager.cancelJob(id);
  if (!cancelled) {
    return NextResponse.json(
      { error: "Job cannot be cancelled or was not found" },
      { status: 404 }
    );
  }
  return NextResponse.json({ id, lifecycleState: "CANCELLED" });
}
