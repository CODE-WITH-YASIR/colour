import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteWorkspaceProject,
  getWorkspaceProject,
  readStore,
  upsertWorkspaceProject,
} from "@/lib/storage/store";
import type { WorkspaceProject } from "@/types/chroma";

const SaveProjectSchema = z.object({
  project: z.any(),
});

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    const project = await getWorkspaceProject(id);
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    return NextResponse.json({ project });
  }
  const store = await readStore();
  return NextResponse.json({ projects: store.projects });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = SaveProjectSchema.safeParse(body);
  if (!parsed.success || !parsed.data.project?.id) {
    return NextResponse.json({ error: "Invalid project payload" }, { status: 400 });
  }

  const saved = await upsertWorkspaceProject(parsed.data.project as WorkspaceProject);
  return NextResponse.json({ project: saved });
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Project id required" }, { status: 400 });
  }
  const projects = await deleteWorkspaceProject(id);
  return NextResponse.json({ projects });
}
